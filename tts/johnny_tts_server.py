# SERVER MODE:
#
# Start server:
# ../venv/bin/python johnny_tts_server.py --serve 8765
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
# ../venv/bin/python johnny_tts_server.py \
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

# Spoofs this process's GPU as gfx1100 (RDNA3) for ROCm's compute kernel
# libraries (rocBLAS/MIOpen/composable-kernel) — the actual RX 9070 XT is
# gfx1201 (RDNA4), which the HSA runtime/driver already recognizes fine, but
# whose kernel tuning databases in onnxruntime-rocm/torch-rocm aren't mature
# yet and segfault on first real dispatch. Set via os.environ (not the shell)
# so it's scoped to this process only, before torch/onnxruntime ever touch
# the GPU — HSA reads this at lazy GPU-context init time.
os.environ.setdefault("HSA_OVERRIDE_GFX_VERSION", "11.0.0")

import subprocess
import socket
import urllib.error
import urllib.request
import warnings
import logging
import queue
import itertools
import threading
import json
import io
import wave
import signal
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import numpy as np
from types import ModuleType
import sys

# Suppress FAISS warnings
np.seterr(over='ignore', invalid='ignore')
warnings.filterwarnings("ignore", category=RuntimeWarning)

logging.basicConfig(
    level=logging.WARNING, format="%(asctime)s [%(levelname)s] %(message)s",
    stream=sys.stdout,  # not the default stderr — see _raise_keyboard_interrupt below
)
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

    # tts_with_rvc only knows how to request "CUDAExecutionProvider" (its
    # device="cuda" branch) — this onnxruntime build is a ROCm build and has
    # no CUDA provider at all, only ROCMExecutionProvider. Transparently
    # redirect so we can reuse the library's existing cuda code path to
    # target the AMD GPU instead of forking/patching tts_with_rvc itself.
    providers = kwargs.get("providers")
    if providers:
        kwargs["providers"] = [
            "ROCMExecutionProvider" if p == "CUDAExecutionProvider" else p
            for p in providers
        ]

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


KOKORO_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "kokoro")


class KokoroProcess:
    """Spawns and owns the Kokoro base-voice service (tts/kokoro/kokoro_server.py),
    which runs in its own venv because Kokoro needs numpy 2 and RVC needs numpy 1.26.
    Same pattern as johnny_stt_server.py's whisper-server child."""

    def __init__(self, port: int, voice: str, speed: float):
        self.base_url = f"http://127.0.0.1:{port}"
        self.voice, self.speed = voice, speed
        python = os.path.join(KOKORO_DIR, "venv", "bin", "python")
        if not os.path.exists(python):
            raise RuntimeError(
                f"Kokoro venv missing ({python}). Set it up as described at the top of "
                "tts/kokoro/kokoro_server.py, or start with --base-voice piper."
            )
        # A leftover instance would answer our health check while ours fails to bind.
        with socket.socket() as s:
            if s.connect_ex(("127.0.0.1", port)) == 0:
                raise RuntimeError(f"port {port} is already in use (a leftover kokoro_server.py?)")
        self._proc = subprocess.Popen(
            [python, os.path.join(KOKORO_DIR, "kokoro_server.py"), "--port", str(port)],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        self._wait_until_ready()

    def _wait_until_ready(self, timeout_s: float = 60.0) -> None:
        deadline = time.monotonic() + timeout_s
        try:
            while time.monotonic() < deadline:
                if self._proc.poll() is not None:
                    raise RuntimeError(f"kokoro_server.py exited early (code {self._proc.returncode})")
                try:
                    urllib.request.urlopen(f"{self.base_url}/health", timeout=1).close()
                    return
                except (urllib.error.URLError, OSError):
                    time.sleep(0.2)
            raise RuntimeError("kokoro_server.py did not become ready in time")
        except BaseException:  # timeout, early exit or Ctrl+C while waiting: don't orphan the child
            self.stop()
            raise

    def synthesize(self, text: str) -> bytes:
        req = urllib.request.Request(
            self.base_url, data=json.dumps({"text": text, "voice": self.voice, "speed": self.speed}).encode(),
            headers={"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=60) as resp:
            return resp.read()

    def stop(self) -> None:
        if self._proc.poll() is None:
            self._proc.terminate()
            try:
                self._proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self._proc.kill()


class JohnnyTTS:
    SENTENCE_GAP_SECONDS = 0.4
    PIPER_SENTENCE_SILENCE_SECONDS = 0.4  # inserted between sentences within one call's text
    # "Engram" colour: Johnny is a voice in your head, so a slightly narrowed band,
    # a light chorus shimmer and a short small-room echo. Set to "" to turn it off.
    # Gains are set so the average loudness matches the plain chain (measured with volumedetect).
    ENGRAM_FILTERS = (
        "lowpass=f=8500,"
        "chorus=0.9:1.0:35:0.2:0.35:1.5,"
        "aecho=0.9:1.0:45|80:0.07|0.03,"  # echo kept faint (0.18|0.09 was too much)
        "volume=1dB,"
    )

    # Base voice = the neutral voice RVC turns into Johnny. Kokoro's delivery is far
    # less flat than Piper's. bm_george: deep and steady, closest to Keanu's Johnny
    # (am_fenrir is livelier but swings high).
    KOKORO_VOICE = "bm_george"
    KOKORO_SPEED = 1.0
    KOKORO_PORT = 8770
    # RVC pitch shift in semitones, per base voice: each base voice sits at a different
    # natural pitch, and these land both in the same register (~118 Hz median).
    RVC_PITCH = {"piper": 2, "kokoro": -4}

    def __init__(self, base_dir="/home/gabdalfy/ai/johnny_the_construct/tts", default_pitch=-2,
                 base_voice="kokoro"):
        if base_voice not in self.RVC_PITCH:
            raise ValueError(f"unknown base voice {base_voice!r}, expected one of {list(self.RVC_PITCH)}")
        self.base_dir = base_dir
        self.default_pitch = default_pitch
        self.base_voice = base_voice
        self.rvc_pitch = self.RVC_PITCH[base_voice]
        self._kokoro = None

        self.piper_model = os.path.join(base_dir, "en_US-joe-medium.onnx")
        if not os.path.exists(self.piper_model):
            self.piper_model = os.path.join(base_dir, "en_US-danny-low.onnx")

        self.johnny_onnx = os.path.join(base_dir, "johnny.onnx")
        self.johnny_index = os.path.join(base_dir, "JohnnyReeverhands", "added_JohnnyReeverhands_v2.index")

        # Load Piper voice into memory ONCE (previously spawned a fresh CLI
        # process — and reloaded the ONNX model + espeak phonemizer — per sentence)
        self.piper_voice = PiperVoice.load(self.piper_model) if base_voice == "piper" else None
        self.piper_syn_config = SynthesisConfig(
            length_scale=1.2,  # 1.3 felt sluggish, 1.1 too fast
            noise_scale=0.75,  # was 0.66 — a bit more pitch/energy variation, less monotone
            noise_w_scale=0.85,  # was 0.7 — below Piper's own ~0.8 default, which
                                  # meant more metronomic/even phoneme timing than
                                  # normal speech; raised for more natural rhythm
        )

        # GPU path caused a HW GPU Hang under HSA_OVERRIDE_GFX_VERSION=11.0.0
        # (not just a process segfault this time) — stopped chasing this after
        # that; CPU is the stable, working baseline.
        self.tts = TTS_RVC(
            model_path=self.johnny_onnx,
            index_path=self.johnny_index,
            f0_method="rmvpe",
            device="cpu"
        )

        # Single long-lived 3-stage pipeline shared by every /speak call, so
        # sentences from separate batches (separate HTTP requests) flow
        # through continuously instead of each batch waiting for the
        # previous one's audio to fully finish playing before it can even
        # start converting. Only one piper/rvc/play worker each — that
        # single-threaded-per-stage property is also what keeps the RVC
        # model and temp file access safe without a lock.
        self._seq_counter = itertools.count(1)
        self._piper_queue = queue.Queue()
        self._rvc_queue = queue.Queue()
        self._play_queue = queue.Queue()
        threading.Thread(target=self._piper_worker, daemon=True).start()
        threading.Thread(target=self._rvc_worker, daemon=True).start()
        threading.Thread(target=self._play_worker, daemon=True).start()

        # One long-lived ffplay process fed a continuous raw PCM stream,
        # instead of spawning a fresh ffplay (and thus a fresh audio device
        # connection) per sentence. Every audio device has some non-zero
        # warm-up latency before it's actually emitting sound, and whatever
        # gets fed in during that window is lost — reopening the device once
        # per sentence meant every sentence ate that cost. Opening it once
        # and never closing it until shutdown means only the very first
        # sound of the session could be clipped, and warmup() below covers
        # even that by warming the device up with silence in advance.
        self._player_proc = None
        self._player_lock = threading.Lock()

        # Started last, so a failure loading anything above can't leave it orphaned.
        if base_voice == "kokoro":
            self._kokoro = KokoroProcess(self.KOKORO_PORT, self.KOKORO_VOICE, self.KOKORO_SPEED)

    def stop_base_voice(self) -> None:
        if self._kokoro is not None:
            self._kokoro.stop()

    def _generate_base(self, text: str):
        """Stage 1 with whichever base voice is configured. Returns (wav_bytes, stage1_ms)."""
        if self._kokoro is None:
            return self._generate_piper(text)
        stage_start = time.monotonic()
        wav_bytes = self._kokoro.synthesize(text)
        return wav_bytes, (time.monotonic() - stage_start) * 1000

    def _piper_worker(self):
        while True:
            seq, text, pitch = self._piper_queue.get()
            piper_wav_bytes, stage1_ms = self._generate_base(text)
            self._rvc_queue.put((seq, text, piper_wav_bytes, stage1_ms, pitch))
            self._piper_queue.task_done()

    def _rvc_worker(self):
        while True:
            seq, text, piper_wav_bytes, stage1_ms, pitch = self._rvc_queue.get()
            audio_bytes, stage2_ms, stage3_ms, stage4_ms = self._convert(
                piper_wav_bytes, text, pitch, label=str(seq), index=seq
            )
            self._log_timing(text, str(seq), stage1_ms, stage2_ms, stage3_ms, stage4_ms, show_stages=False)
            self._play_queue.put(audio_bytes)
            self._rvc_queue.task_done()

    def _play_worker(self):
        while True:
            audio_bytes = self._play_queue.get()
            self._play(audio_bytes)
            self._play_queue.task_done()

    def _ensure_player(self, framerate: int, channels: int, sampwidth: int) -> None:
        if self._player_proc is not None:
            return
        with self._player_lock:
            if self._player_proc is not None:
                return
            if channels != 1:
                # This build's ffplay rejects -ac/-channels outright ("Option
                # not found") regardless of position, so channel count can't
                # be forced via the CLI — relying on the raw PCM demuxer's
                # default (mono), which is also all this pipeline ever
                # produces. Warn loudly if that ever stops being true.
                logger.warning(
                    "Audio has %d channels but the player can only assume mono "
                    "(this ffplay build's -ac flag is broken) — playback may be wrong",
                    channels,
                )
            sample_fmt = {1: "u8", 2: "s16le", 4: "s32le"}[sampwidth]
            cmd = [
                "ffplay", "-nodisp", "-autoexit", "-hide_banner", "-loglevel", "error",
                "-f", sample_fmt, "-ar", str(framerate), "-i", "pipe:0",
            ]
            self._player_proc = subprocess.Popen(
                cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
            )

    def close_player(self) -> None:
        """Closes the player's stdin and waits for it to actually finish
        draining/playing everything already written — use this when there's
        truly nothing more coming (CLI one-shot mode), since closing stdin
        is what lets -autoexit end the process once playback catches up."""
        if self._player_proc is None:
            return
        try:
            self._player_proc.stdin.close()
        except OSError:
            pass
        self._player_proc.wait()
        self._player_proc = None

    def stop_player(self) -> None:
        """Immediately terminates the player — for server shutdown, where we
        don't want Ctrl+C to hang waiting for queued speech to finish."""
        if self._player_proc is None:
            return
        self._player_proc.terminate()
        try:
            self._player_proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            self._player_proc.kill()
        self._player_proc = None

    def wait_idle(self) -> None:
        """Blocks until every sentence enqueued so far has been generated,
        converted, and written to the player. Only needed for the CLI
        one-shot mode — the HTTP server returns 202 immediately and never
        waits on this. Note this doesn't guarantee audio has *finished
        playing* (writes to the player return almost immediately) — call
        close_player() afterward for that."""
        self._piper_queue.join()
        self._rvc_queue.join()
        self._play_queue.join()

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
            pitch=self.rvc_pitch,  # per base voice, see RVC_PITCH (Piper's +2 was the confirmed register)
            index_rate=0.8,      # reverted from 0.5 — back to the confirmed-good value
            protect=0.4,         # was 0.8 — that heavily shielded consonants from
                                  # conversion while vowels converted fully, creating
                                  # a seam between under- and over-converted sounds;
                                  # lower value converts more consistently throughout
            filter_radius=3,      # reverted from 5 — back to the confirmed-good value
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
                f"{self.ENGRAM_FILTERS}"  # before compand/limiter so echo peaks are still caught
                # was -20/-10 — that boosted quiet parts by a full 10dB, flattening
                # natural loudness variation into a more uniform/monotone level
                "compand=attacks=0.01:decays=0.1:points=-60/-60|-20/-15|0/-3,"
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
        piper_wav_bytes, stage1_ms = self._generate_base(text)
        audio_bytes, stage2_ms, stage3_ms, stage4_ms = self._convert(piper_wav_bytes, text, pitch, label)
        self._log_timing(text, label, stage1_ms, stage2_ms, stage3_ms, stage4_ms)
        return audio_bytes

    def warmup(self) -> None:
        """Run one throwaway sentence through the full pipeline (discarding
        the audio) so the RMVPE/Faiss caches and onnxruntime's first-call
        overhead (thread pool init, kernel warmup) are already paid for
        before the first real request arrives. Only call this in server
        mode — in one-shot CLI mode it would just add dead time.

        Also opens the persistent audio player early and feeds it a burst
        of silence (matching the real pipeline's output format) instead of
        the actual "Warmup." speech — this pays the device's warm-up
        latency cost up front, inaudibly, so the first real sentence plays
        cleanly from its very first sample instead of eating that cost
        itself."""
        stage_start = time.monotonic()
        piper_wav_bytes, _ = self._generate_base("Warmup.")
        audio_bytes, *_ = self._convert(piper_wav_bytes, "Warmup.")

        with wave.open(io.BytesIO(audio_bytes), "rb") as wf:
            framerate, channels, sampwidth = wf.getframerate(), wf.getnchannels(), wf.getsampwidth()
        self._ensure_player(framerate, channels, sampwidth)
        silence_ms = 300
        silence_frames = bytes(int(framerate * channels * sampwidth * silence_ms / 1000))
        self._player_proc.stdin.write(silence_frames)
        self._player_proc.stdin.flush()

        logger.info("Warmup complete: %.0fms", (time.monotonic() - stage_start) * 1000)

    @staticmethod
    def _log_timing(text, label, stage1_ms, stage2_ms, stage3_ms, stage4_ms, show_stages=True):
        total_ms = stage1_ms + stage2_ms + stage3_ms + stage4_ms
        suffix = f" ({label})" if label else ""
        header = f'String processing time{suffix}: {total_ms:,.0f} ms. -> "{text}"'
        logger.info(header)
        # Per-stage breakdown, commented out to keep terminal output clean —
        # uncomment if you need the Stage 1-4 detail again.
        # if not show_stages:
        #     return
        # logger.info(
        #     header + "\n\t\t\t\tStage 1 (Piper generation): %.0fms\n\t\t\t\tStage 2 (Resample to 48kHz): %.0fms"
        #     "\n\t\t\t\tStage 3 (RVC voice conversion): %.0fms\n\t\t\t\tStage 4 (Master EQ post-processing): %.0fms",
        #     stage1_ms, stage2_ms, stage3_ms, stage4_ms
        # )

    def _play(self, audio_bytes: bytes) -> None:
        with wave.open(io.BytesIO(audio_bytes), "rb") as wf:
            framerate, channels, sampwidth = wf.getframerate(), wf.getnchannels(), wf.getsampwidth()
            frames = wf.readframes(wf.getnframes())
        self._ensure_player(framerate, channels, sampwidth)
        try:
            self._player_proc.stdin.write(frames)
            self._player_proc.stdin.flush()
        except (BrokenPipeError, OSError):
            logger.exception("Playback pipe broke — player process may have died")

    def speak_and_play(self, text: str, pitch: int = None) -> None:
        self._play(self._process(text, pitch))

    def speak_all(self, texts: list, pitch: int = None) -> None:
        """Feeds sentences into the persistent piper/rvc/play pipeline. Doesn't
        block on conversion or playback — just enqueues and returns, so
        consecutive /speak calls (e.g. one per LLM-generated sentence) flow
        through the same pipeline back-to-back instead of each one waiting
        for the previous call's audio to finish playing first."""
        if not texts:
            return

        logger.info("Batch received (%d strings). Enqueued for continuous playback.", len(texts))
        for text in texts:
            self._piper_queue.put((next(self._seq_counter), text, pitch))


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


_shutting_down = threading.Event()


def _raise_keyboard_interrupt(signum, frame):
    # SIGTERM (what the launcher's terminate()/pkill send, unlike Ctrl+C's
    # SIGINT) has no default Python handling at all — it kills the process
    # immediately with zero cleanup. Routing it through the same
    # KeyboardInterrupt path as Ctrl+C means one cleanup path handles both.
    if _shutting_down.is_set():
        return  # already shutting down; a second signal shouldn't interrupt cleanup again
    _shutting_down.set()
    # Any later error/warning noise (ours or CPython's own internals, e.g. a
    # redundant second signal landing during interpreter-shutdown thread
    # cleanup, which has no try/except around it to catch cleanly) gets
    # silently swallowed from here on — our own logging goes to stdout
    # (configured above), so intentional "Stopping..." messages still show.
    sys.stderr = open(os.devnull, "w")
    raise KeyboardInterrupt


def serve(port: int = 8765, base_voice: str = "kokoro") -> None:
    # Both routed through the same guarded handler — Python's own default
    # SIGINT handling would otherwise raise an unguarded second
    # KeyboardInterrupt if Ctrl+C fires again during interpreter shutdown.
    signal.signal(signal.SIGINT, _raise_keyboard_interrupt)
    signal.signal(signal.SIGTERM, _raise_keyboard_interrupt)

    tts = JohnnyTTS(base_voice=base_voice)
    try:
        logger.info("Startup time: %.0fms (base voice: %s)", (time.monotonic() - _startup_start) * 1000, base_voice)

        tts.warmup()

        _SpeakRequestHandler.tts = tts
        server = ThreadingHTTPServer(("127.0.0.1", port), _SpeakRequestHandler)
        logger.info("Ready. Listening on http://127.0.0.1:%d/speak", port)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        logger.info("Stopping Text-to-Speech...")
        server.server_close()
        tts.stop_player()
    finally:
        tts.stop_base_voice()  # never leave the Kokoro child running


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(
        description="Johnny's text-to-speech: base voice (Kokoro or Piper) -> RVC -> EQ.",
        epilog='One-shot: johnny_tts_server.py "Sentence one" "Sentence two"   Server: johnny_tts_server.py --serve 8765',
    )
    parser.add_argument("--serve", type=int, nargs="?", const=8765, metavar="PORT", help="run as HTTP server (default port 8765)")
    parser.add_argument("--base-voice", choices=sorted(JohnnyTTS.RVC_PITCH), default="kokoro",
                        help="neutral voice that RVC converts into Johnny (default: kokoro)")
    parser.add_argument("texts", nargs="*", help="sentences to speak once, without a server")
    args = parser.parse_args()

    if args.serve is not None:
        serve(args.serve, args.base_voice)
    else:
        if not args.texts:
            parser.print_help()
            sys.exit(1)

        logger.info("Stage 0 (Startup): %.0fms", (time.monotonic() - _startup_start) * 1000)

        tts = JohnnyTTS(base_voice=args.base_voice)
        try:
            tts.speak_all(args.texts)
            tts.wait_idle()
            tts.close_player()
        finally:
            tts.stop_base_voice()
