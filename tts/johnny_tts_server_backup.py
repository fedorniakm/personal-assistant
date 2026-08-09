# SERVER MODE:
#
# Start server:
# /home/gabdalfy/ai/johnny_the_construct/tts/venv/bin/python johnny_tts_server.py --serve 8765
#
# CLI command to send it to the server:
# cat > /tmp/speak_payload.json <<'EOF'
# {
#   "texts": [
#     "Wake the fuck up, Samurai. We have a city to burn.",
#     "I saw corps strip farmers of water… and eventually of land.",
#     "Saw them transform Night City into a machine fueled by people’s crushed spirits, broken dreams, and emptied pockets.",
#     "Corps have controlled our lives, taken lots… and now they’re after our souls!",
#     "V, I’ve declared war not because capitalism is a thorn in my side or outta nostalgia for an America gone by.",
#     "This war’s a people’s war against a system that’s spiraled outta our control.",
#     "It’s a war against the fuckin’ forces of entropy, understand?",
#     "Do whatever it takes to stop them, defeat them, gut them.",
#     "If I gotta kill, I’ll kill.",
#     "If I need your body, I’ll fuckin’ take it!",
#     "Fuckin’ hell… You still don’t see it.",
#     "But you will one day."
#   ]
# }
# EOF
#
# curl -X POST http://127.0.0.1:8765/speak \
#   -H "Content-Type: application/json" \
#   --data-binary @/tmp/speak_payload.json

# For direct CLI command (no server):
#
# /home/gabdalfy/ai/johnny_the_construct/tts/venv/bin/python johnny_tts_server.py \
#   "Wake the fuck up, Samurai. We have a city to burn." \
#   "I saw corps strip farmers of water… and eventually of land." \
#   "Saw them transform Night City into a machine fueled by people’s crushed spirits, broken dreams, and emptied pockets." \
#   "Corps have controlled our lives, taken lots… and now they’re after our souls\!" \
#   "V, I’ve declared war not because capitalism is a thorn in my side or outta nostalgia for an America gone by." \
#   "This war’s a people’s war against a system that’s spiraled outta our control." \
#   "It’s a war against the fuckin’ forces of entropy, understand?" \
#   "Do whatever it takes to stop them, defeat them, gut them." \
#   "If I gotta kill, I’ll kill." \
#   "If I need your body, I’ll fuckin’ take it\!" \
#   "Fuckin’ hell… You still don’t see it." \
#   "But you will one day."



import time
_startup_start = time.monotonic()

import os
import subprocess
import warnings
import logging
import queue
import threading
import json
import io
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import numpy as np
from types import ModuleType
import sys

# Suppress FAISS warnings
np.seterr(over='ignore', invalid='ignore')
warnings.filterwarnings("ignore", category=RuntimeWarning)

logging.basicConfig(level=logging.WARNING, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("johnny_tts")
logger.setLevel(logging.INFO)

# Python 3.14 pkg_resources fallback
try:
    import pkg_resources
except ImportError:
    mock_pkg = ModuleType("pkg_resources")
    class MockDist: version = "0.3.4"
    mock_pkg.get_distribution = lambda name: MockDist()
    sys.modules["pkg_resources"] = mock_pkg

import onnxruntime as ort
from tts_with_rvc import TTS_RVC
import tts_with_rvc.lib.infer_pack.onnx_inference as onnx_inf
from piper import PiperVoice
from piper.config import SynthesisConfig

# -------------------------------------------------------------------
# Cap onnxruntime thread pools and disable spin-waiting on every session
# in the process (Piper's + RVC's main model, ContentVec, RMVPE). Each
# session defaults to a thread pool sized to all CPU cores that spin-waits
# (busy-polls) to minimize latency between calls. With Piper now living
# in-process for the server's lifetime instead of exiting after each
# sentence (which used to tear its thread pool down), its spinning threads
# can contend for CPU with RVC's sessions continuously, not just during
# Piper's brief active windows — this caps that contention.
# -------------------------------------------------------------------
_orig_ort_session_init = ort.InferenceSession.__init__
def _tuned_ort_session_init(self, *args, **kwargs):
    opts = kwargs.get("sess_options")
    if opts is None:
        opts = ort.SessionOptions()
        kwargs["sess_options"] = opts
    opts.intra_op_num_threads = 4
    opts.inter_op_num_threads = 1
    try:
        opts.add_session_config_entry("session.intra_op.allow_spinning", "0")
        opts.add_session_config_entry("session.inter_op.allow_spinning", "0")
    except Exception:
        pass
    return _orig_ort_session_init(self, *args, **kwargs)

ort.InferenceSession.__init__ = _tuned_ort_session_init

# tts_with_rvc calls logger.parent.setLevel(logging.INFO) at inference time
# (onnx_inference.py), which is more specific than "tts_with_rvc" and wins
# over it. Pin the actual emitting loggers themselves so it can't override us.
onnx_inf.logger.setLevel(logging.WARNING)
logging.getLogger("tts_with_rvc.inference_onnx").setLevel(logging.WARNING)

# -------------------------------------------------------------------
# Fix 1: Suppress Python 3.14 Interpreter Shutdown Error in TTS_RVC
# -------------------------------------------------------------------
_orig_rvc_del = getattr(TTS_RVC, "__del__", None)
def safe_rvc_del(self):
    if _orig_rvc_del:
        try:
            _orig_rvc_del(self)
        except Exception:
            pass  # Ignore thread join failures during Python finalization

TTS_RVC.__del__ = safe_rvc_del

# Onnx forward patch
def patched_forward(self, hubert, hubert_length, pitch, pitchf, ds, rnd):
    inputs = self.model.get_inputs()
    if hubert.ndim == 3 and hubert.shape[1] == 768 and hubert.shape[2] != 768:
        hubert = np.transpose(hubert, (0, 2, 1))
    feed_dict = {
        inputs[0].name: hubert.astype(np.float32),
        inputs[1].name: hubert_length.astype(np.int64),
        inputs[2].name: pitch.astype(np.int64),
        inputs[3].name: pitchf.astype(np.float32),
    }
    if len(inputs) >= 5:
        inp_name = inputs[4].name
        feed_dict[inp_name] = np.array([0], dtype=np.int64) if inp_name == "sid" else ds.astype(np.int64)
    if len(inputs) >= 6:
        feed_dict[inputs[5].name] = rnd.astype(np.float32)
    return self.model.run(None, feed_dict)[0]

onnx_inf.OnnxRVC.forward = patched_forward

# -------------------------------------------------------------------
# Cache the RMVPE F0 predictor and Faiss index across calls. The library
# otherwise reloads both from disk on every single voiceover_file() call
# (OnnxRVC.inference() constructs a fresh RMVPEONNXPredictor and re-reads
# the Faiss index every time), even though the model/index path never
# changes between sentences.
# -------------------------------------------------------------------
_f0_predictor_cache = {}
_orig_get_f0_predictor = onnx_inf.get_f0_predictor
def cached_get_f0_predictor(f0_predictor_str, hop_length, sampling_rate, device, **kwargs):
    key = (f0_predictor_str, hop_length, sampling_rate, device)
    if key not in _f0_predictor_cache:
        _f0_predictor_cache[key] = _orig_get_f0_predictor(
            f0_predictor_str, hop_length, sampling_rate, device, **kwargs
        )
    return _f0_predictor_cache[key]

onnx_inf.get_f0_predictor = cached_get_f0_predictor

_index_cache = {}
_orig_load_index = onnx_inf.OnnxRVC.load_index
def cached_load_index(self, index_path):
    if not index_path:
        return _orig_load_index(self, index_path)
    if index_path not in _index_cache:
        _index_cache[index_path] = _orig_load_index(self, index_path)
    return _index_cache[index_path]

onnx_inf.OnnxRVC.load_index = cached_load_index


class JohnnyTTS:
    SENTENCE_GAP_SECONDS = 0.4
    PIPER_SENTENCE_SILENCE_SECONDS = 0.4  # inserted between sentences within one call's text

    def __init__(self, base_dir="/home/gabdalfy/ai/johnny_the_construct/tts", default_pitch=-2):
        self.base_dir = base_dir
        self.default_pitch = default_pitch

        self.piper_model = os.path.join(base_dir, "en_US-joe-medium.onnx")
        if not os.path.exists(self.piper_model):
            self.piper_model = os.path.join(base_dir, "en_US-danny-low.onnx")

        self.johnny_onnx = os.path.join(base_dir, "johnny.onnx")
        self.johnny_index = os.path.join(base_dir, "JohnnyReeverhands", "added_JohnnyReeverhands_v2.index")

        # Load Piper voice into memory ONCE (previously spawned a fresh CLI
        # process — and reloaded the ONNX model + espeak phonemizer — per sentence)
        self.piper_voice = PiperVoice.load(self.piper_model)
        self.piper_syn_config = SynthesisConfig(
            length_scale=1.3,
            noise_scale=0.66,
            noise_w_scale=0.7,
        )

        # Load RVC model into memory ONCE
        self.tts = TTS_RVC(
            model_path=self.johnny_onnx,
            index_path=self.johnny_index,
            f0_method="rmvpe",
            device="cpu"
        )

        # Serializes access when serving concurrent HTTP requests — the
        # RVC model and the shared temp file names aren't safe for parallel use.
        self._lock = threading.Lock()

    def _generate_piper(self, text: str):
        """Stage 1 only — runs Piper in-process and returns (wav_bytes, stage1_ms).
        Split out so it can run in its own thread, ahead of RVC conversion
        of the previous sentence. No subprocess, no disk write — the voice
        model is loaded once in __init__ instead of reloaded per call."""
        stage_start = time.monotonic()
        buffer = io.BytesIO()
        with wave.open(buffer, "wb") as wav_file:
            wav_params_set = False
            silence_bytes = b""
            for i, chunk in enumerate(self.piper_voice.synthesize(text, self.piper_syn_config)):
                if not wav_params_set:
                    wav_file.setframerate(chunk.sample_rate)
                    wav_file.setsampwidth(chunk.sample_width)
                    wav_file.setnchannels(chunk.sample_channels)
                    wav_params_set = True
                    silence_bytes = bytes(int(chunk.sample_rate * self.PIPER_SENTENCE_SILENCE_SECONDS * 2))
                if i > 0:
                    wav_file.writeframes(silence_bytes)
                wav_file.writeframes(chunk.audio_int16_bytes)
        stage1_ms = (time.monotonic() - stage_start) * 1000
        return buffer.getvalue(), stage1_ms

    def _convert(self, piper_wav_bytes: bytes, text: str, pitch: int = None, label: str = None, index=None) -> bytes:
        """Stages 2-4 — resample, RVC conversion, master EQ. Consumes the
        Piper wav produced by _generate_piper and cleans up all temp files."""
        pitch = pitch if pitch is not None else self.default_pitch
        suffix = f"_{index}" if index is not None else ""
        temp_48k = os.path.join(self.base_dir, f"temp_piper_48k{suffix}.wav")
        temp_raw_rvc = os.path.join(self.base_dir, f"temp_raw_rvc{suffix}.wav")

        # 2. Resample to 48kHz — Piper wav bytes are piped in via stdin, never written to disk
        stage_start = time.monotonic()
        subprocess.run(
            ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-f", "wav", "-i", "pipe:0", "-ar", "48000", temp_48k],
            input=piper_wav_bytes,
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True
        )
        stage2_ms = (time.monotonic() - stage_start) * 1000

        # 3. RVC Voice Conversion
        stage_start = time.monotonic()
        self.tts.voiceover_file(
            input_path=temp_48k,
            output_filename=temp_raw_rvc,
            pitch=2,    # Uses the function argument (-3)
            index_rate=0.8,      # Balanced character rasp vs. clean audio
            protect=0.8,         # Prevent harsh consonant artifacts
            filter_radius=3,      # Smooth out pitch jumps
            rms_mix_rate=0.8     # Keep audio volume stable
        )
        stage3_ms = (time.monotonic() - stage_start) * 1000

        # 4. Master EQ Post-Processing (Includes Peak Limiter to eliminate clipping),
        # captured in memory — johnny_output.wav is never written.
        stage_start = time.monotonic()
        ffmpeg_post_cmd = [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", temp_raw_rvc,
            "-af", (
                "highpass=f=75,"
                "equalizer=f=180:width_type=h:w=100:g=2.5,"
                "equalizer=f=3200:width_type=h:w=1000:g=1.2,"
                "compand=attacks=0.01:decays=0.1:points=-60/-60|-20/-10|0/-3,"
                "alimiter=limit=-1.0dB,"
                f"apad=pad_dur={self.SENTENCE_GAP_SECONDS}"
            ),
            "-f", "wav", "pipe:1"
        ]
        audio_bytes = subprocess.run(
            ffmpeg_post_cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True
        ).stdout
        stage4_ms = (time.monotonic() - stage_start) * 1000

        # Clean intermediate temp files
        for f in [temp_48k, temp_raw_rvc]:
            if os.path.exists(f):
                os.remove(f)

        return audio_bytes, stage2_ms, stage3_ms, stage4_ms

    def _process(self, text: str, pitch: int = None, label: str = None) -> bytes:
        """Single-sentence path: runs Piper then conversion back-to-back (no overlap)."""
        piper_wav_bytes, stage1_ms = self._generate_piper(text)
        audio_bytes, stage2_ms, stage3_ms, stage4_ms = self._convert(piper_wav_bytes, text, pitch, label)
        self._log_timing(text, label, stage1_ms, stage2_ms, stage3_ms, stage4_ms)
        return audio_bytes

    def warmup(self) -> None:
        """Run one throwaway sentence through the full pipeline (discarding
        the audio) so the RMVPE/Faiss caches and onnxruntime's first-call
        overhead (thread pool init, kernel warmup) are already paid for
        before the first real request arrives. Only call this in server
        mode — in one-shot CLI mode it would just add dead time."""
        stage_start = time.monotonic()
        piper_wav_bytes, _ = self._generate_piper("Warmup.")
        self._convert(piper_wav_bytes, "Warmup.")
        logger.info("Warmup complete: %.0fms", (time.monotonic() - stage_start) * 1000)

    @staticmethod
    def _log_timing(text, label, stage1_ms, stage2_ms, stage3_ms, stage4_ms, show_stages=True):
        total_ms = stage1_ms + stage2_ms + stage3_ms + stage4_ms
        suffix = f" ({label})" if label else ""
        header = f'String processing time{suffix}: {total_ms:,.0f} ms. -> "{text}"'
        if not show_stages:
            logger.info(header)
            return
        logger.info(
            header + "\n\t\t\t\tStage 1 (Piper generation): %.0fms\n\t\t\t\tStage 2 (Resample to 48kHz): %.0fms"
            "\n\t\t\t\tStage 3 (RVC voice conversion): %.0fms\n\t\t\t\tStage 4 (Master EQ post-processing): %.0fms",
            stage1_ms, stage2_ms, stage3_ms, stage4_ms
        )

    @staticmethod
    def _play(audio_bytes: bytes) -> None:
        ffplay_cmd = ["ffplay", "-nodisp", "-autoexit", "-hide_banner", "-loglevel", "error", "-i", "-"]
        subprocess.run(
            ffplay_cmd, input=audio_bytes,
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True
        )

    def speak_and_play(self, text: str, pitch: int = None) -> None:
        self._play(self._process(text, pitch))

    def speak_all(self, texts: list, pitch: int = None) -> None:
        """3-stage pipeline: Piper generation for sentence N+1 overlaps with
        RVC/EQ conversion of sentence N, which overlaps with playback of N-1.
        Playback itself stays strictly in order."""
        with self._lock:
            n = len(texts)
            logger.info("Batch received (%d strings). Starting processing.", n)

            piper_queue = queue.Queue()
            play_queue = queue.Queue()
            batch_start = time.monotonic()
            stage_totals = [0.0, 0.0, 0.0, 0.0]  # summed stage1-4 ms across all sentences

            def piper_worker():
                for i, text in enumerate(texts, 1):
                    piper_wav_bytes, stage1_ms = self._generate_piper(text)
                    piper_queue.put((i, text, piper_wav_bytes, stage1_ms))
                piper_queue.put(None)  # sentinel: no more sentences

            def rvc_worker():
                while True:
                    item = piper_queue.get()
                    if item is None:
                        break
                    i, text, piper_wav_bytes, stage1_ms = item
                    audio_bytes, stage2_ms, stage3_ms, stage4_ms = self._convert(
                        piper_wav_bytes, text, pitch, label=f"{i}/{n}", index=i
                    )
                    self._log_timing(text, f"{i}/{n}", stage1_ms, stage2_ms, stage3_ms, stage4_ms, show_stages=False)
                    for idx, ms in enumerate([stage1_ms, stage2_ms, stage3_ms, stage4_ms]):
                        stage_totals[idx] += ms
                    play_queue.put(audio_bytes)
                play_queue.put(None)  # sentinel: no more audio

            def play_worker():
                while True:
                    audio_bytes = play_queue.get()
                    if audio_bytes is None:
                        break
                    self._play(audio_bytes)

            piper_thread = threading.Thread(target=piper_worker)
            rvc_thread = threading.Thread(target=rvc_worker)
            play_thread = threading.Thread(target=play_worker)
            piper_thread.start()
            rvc_thread.start()
            play_thread.start()
            piper_thread.join()
            rvc_thread.join()

            wall_ms = (time.monotonic() - batch_start) * 1000  # actual elapsed processing time
            work_ms = sum(stage_totals)  # sum of each stage's own total — overlapping time counted twice
            stage_names = ["Piper generation", "Resample to 48kHz", "RVC voice conversion", "Master EQ post-processing"]
            stage_lines = "".join(
                f'\n\t\t\t\tStage {idx + 1}: {name} - total time ({ms / work_ms * 100:.1f}%) {ms:,.0f} ms'
                for idx, (name, ms) in enumerate(zip(stage_names, stage_totals))
            )
            logger.info(
                f"Finished batch ({n} strings) in {wall_ms:,.0f} ms. "
                f"Cumulative processing time: {work_ms:,.0f} ms" + stage_lines
            )

            play_thread.join()  # let remaining queued playback finish before returning


class _SpeakRequestHandler(BaseHTTPRequestHandler):
    tts = None  # set by serve() before the server starts accepting connections

    def log_message(self, format, *args):
        pass  # silence default per-request access log; our own logger covers this

    def do_POST(self):
        if self.path != "/speak":
            self.send_response(404)
            self.end_headers()
            return

        length = int(self.headers.get("Content-Length", 0))
        try:
            payload = json.loads(self.rfile.read(length))
            texts = payload["texts"]
            if not isinstance(texts, list) or not all(isinstance(t, str) for t in texts):
                raise ValueError
        except (json.JSONDecodeError, KeyError, ValueError):
            self.send_response(400)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"error": "expected JSON body: {\\"texts\\": [\\"...\\", ...]}"}')
            return

        def run_batch():
            try:
                self.tts.speak_all(texts)
            except Exception:
                logger.exception("Batch failed (%d strings)", len(texts))

        threading.Thread(target=run_batch, daemon=True).start()

        self.send_response(202)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(b'{"status": "accepted"}')


def serve(port: int = 8765) -> None:
    tts = JohnnyTTS()
    logger.info("Startup time: %.0fms", (time.monotonic() - _startup_start) * 1000)

    tts.warmup()

    _SpeakRequestHandler.tts = tts
    server = ThreadingHTTPServer(("127.0.0.1", port), _SpeakRequestHandler)
    logger.info("Ready. Listening on http://127.0.0.1:%d/speak", port)
    server.serve_forever()


if __name__ == "__main__":
    if len(sys.argv) >= 2 and sys.argv[1] == "--serve":
        port = int(sys.argv[2]) if len(sys.argv) >= 3 else 8765
        serve(port)
    else:
        texts = sys.argv[1:]
        if not texts:
            print(
                "Usage:\n"
                "  python johnny_tts_server.py \"Sentence one\" \"Sentence two\" ...\n"
                "  python johnny_tts_server.py --serve [port]"
            )
            sys.exit(1)

        logger.info("Stage 0 (Startup): %.0fms", (time.monotonic() - _startup_start) * 1000)

        tts = JohnnyTTS()
        tts.speak_all(texts)
