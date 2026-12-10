# SERVER MODE:
#
# Start server:
# /home/gabdalfy/ai/johnny_the_construct/tts/venv_chatterbox/bin/python tts_chatterbox_server.py --serve 8765
#
# Drop-in alternative to johnny_tts_server.py for A/B testing Chatterbox TTS 2
# (native voice cloning, single-stage) against the existing Piper+RVC
# pipeline. Same request/response contract on /speak, so johnny_llm_server.py
# can point --tts-url at whichever one is running without any changes.
#
# Voice: clones Johnny's voice directly from johnny_reference.wav (a 10s clip
# trimmed from johnny_output.wav, i.e. already-RVC-converted audio, not a
# pristine source recording — swap in a cleaner clip via --reference if you
# have one; a few seconds of clean speech is enough).
#
# CLI command to send it to the server:
# curl -X POST http://127.0.0.1:8765/speak \
#   -H "Content-Type: application/json" \
#   -d '{"texts": ["Wake the fuck up, Samurai. We have a city to burn."]}'
#
# For direct CLI command (no server):
#
# /home/gabdalfy/ai/johnny_the_construct/tts/venv_chatterbox/bin/python tts_chatterbox_server.py \
#   "Wake the fuck up, Samurai. We have a city to burn." \
#   "Time to burn it all down."


import time
_startup_start = time.monotonic()

import os
import sys
import io
import json
import wave
import queue
import itertools
import argparse
import logging
import subprocess
import threading
import signal
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from types import ModuleType

logging.basicConfig(
    level=logging.WARNING, format="%(asctime)s [%(levelname)s] %(message)s",
    stream=sys.stdout,  # not the default stderr — see _raise_keyboard_interrupt below
)
logger = logging.getLogger("johnny_tts_chatterbox")
logger.setLevel(logging.INFO)

# Python 3.14 pkg_resources fallback — same shim needed elsewhere in this
# project (onnxruntime/tts_with_rvc/webrtcvad all hit this); harmless if
# chatterbox's own dependency chain doesn't actually need it.
try:
    import pkg_resources
except ImportError:
    mock_pkg = ModuleType("pkg_resources")
    class MockDist: version = "0.3.4"
    mock_pkg.get_distribution = lambda name: MockDist()
    sys.modules["pkg_resources"] = mock_pkg

import numpy as np
import librosa
import torch

# chatterbox-tts 0.1.7's reference-audio loading path (prepare_conditionals)
# calls librosa.resample(), which returns float64 regardless of the input
# dtype. Downstream consumers (the S3 tokenizer's mel filterbank AND the
# voice encoder's LSTM, in two separate places) are float32-only and raise
# "expected type Double, found Float" / "input must have type float32, got
# float64" — patching at the source instead of chasing each consumer.
_orig_librosa_resample = librosa.resample
def _patched_librosa_resample(*args, **kwargs):
    return _orig_librosa_resample(*args, **kwargs).astype(np.float32)
librosa.resample = _patched_librosa_resample

# Turbo variant — the standard ChatterboxTTS English model measured ~22s to
# generate a single sentence on this CPU (see conversation notes); Turbo
# measured ~12s for a similar sentence (RTF ~1.24, still slower than
# real-time, but meaningfully better).
from chatterbox.tts_turbo import ChatterboxTurboTTS

BASE_DIR = os.path.dirname(os.path.abspath(__file__))


class JohnnyChatterboxTTS:
    SENTENCE_GAP_SECONDS = 0.4

    def __init__(self, base_dir=BASE_DIR, reference_clip=None, device=None):
        self.base_dir = base_dir
        self.reference_clip = reference_clip or os.path.join(base_dir, "johnny_reference.wav")
        if not os.path.exists(self.reference_clip):
            raise FileNotFoundError(f"Voice reference clip not found: {self.reference_clip}")

        if device is None:
            device = "cuda" if torch.cuda.is_available() else "cpu"
        self.device = device

        logger.info("Loading Chatterbox TTS model (%s)...", device)
        if device == "cpu":
            torch.set_num_threads(max(1, os.cpu_count() - 2))
        self.model = ChatterboxTurboTTS.from_pretrained(device=device)

        # Single-stage pipeline — Chatterbox does generation + voice cloning
        # in one call, so there's no Piper/RVC split, just generate -> play.
        # Persistent player (below) is the same fix as johnny_tts_server.py:
        # one long-lived ffplay process fed a continuous PCM stream instead
        # of spawning a fresh one per sentence, so the audio device only
        # warms up once instead of clipping the start of every sentence.
        self._seq_counter = itertools.count(1)
        self._gen_queue = queue.Queue()
        self._play_queue = queue.Queue()
        threading.Thread(target=self._gen_worker, daemon=True).start()
        threading.Thread(target=self._play_worker, daemon=True).start()

        self._player_proc = None
        self._player_lock = threading.Lock()

    def _generate(self, text: str):
        stage_start = time.monotonic()
        with torch.inference_mode():
            wav_tensor = self.model.generate(text, audio_prompt_path=self.reference_clip)
        raw_wav_bytes = self._tensor_to_wav_bytes(wav_tensor)
        gen_ms = (time.monotonic() - stage_start) * 1000

        stage_start = time.monotonic()
        audio_bytes = self._post_process(raw_wav_bytes)
        post_ms = (time.monotonic() - stage_start) * 1000
        return audio_bytes, gen_ms, post_ms

    def _tensor_to_wav_bytes(self, wav_tensor) -> bytes:
        """torchaudio.save() dropped its built-in WAV encoder in favor of a
        separate torchcodec package in newer versions — rather than add that
        dependency, convert the raw float tensor to int16 PCM and write the
        WAV manually via the stdlib, same as the rest of this project."""
        audio_np = wav_tensor.squeeze().detach().cpu().numpy()
        audio_int16 = np.clip(audio_np * 32767, -32768, 32767).astype(np.int16)
        buffer = io.BytesIO()
        with wave.open(buffer, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(self.model.sr)
            wf.writeframes(audio_int16.tobytes())
        return buffer.getvalue()

    def _post_process(self, wav_bytes: bytes) -> bytes:
        """Light safety/consistency pass only — no EQ curve here, since the
        one in johnny_tts_server.py was tuned specifically for the RVC
        voice's frequency balance and wouldn't transfer to Chatterbox's own
        output character."""
        cmd = [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-f", "wav", "-i", "pipe:0",
            "-af", f"highpass=f=75,alimiter=limit=-1.0dB,apad=pad_dur={self.SENTENCE_GAP_SECONDS}",
            "-f", "wav", "pipe:1",
        ]
        return subprocess.run(
            cmd, input=wav_bytes, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True
        ).stdout

    def _gen_worker(self):
        while True:
            seq, text = self._gen_queue.get()
            audio_bytes, gen_ms, post_ms = self._generate(text)
            logger.info(
                'String processing time (%d): %.0f ms (gen %.0fms + post %.0fms). -> "%s"',
                seq, gen_ms + post_ms, gen_ms, post_ms, text
            )
            self._play_queue.put(audio_bytes)
            self._gen_queue.task_done()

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
                # Same ffplay build quirk as johnny_tts_server.py: -ac/-channels
                # is broken ("Option not found") on this system regardless of
                # position, so channel count can't be forced via the CLI.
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

    def close_player(self) -> None:
        """Closes the player's stdin and waits for it to actually finish
        draining/playing everything already written — use this when there's
        truly nothing more coming (CLI one-shot mode)."""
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

    def warmup(self) -> None:
        """Runs one throwaway sentence through the full pipeline so the
        model's first-call overhead is paid for before the first real
        request, and opens the persistent player early with a burst of
        silence (not the actual "Warmup." speech) so the audio device is
        already warm by the time the first real sentence plays."""
        stage_start = time.monotonic()
        audio_bytes, gen_ms, post_ms = self._generate("Warmup.")

        with wave.open(io.BytesIO(audio_bytes), "rb") as wf:
            framerate, channels, sampwidth = wf.getframerate(), wf.getnchannels(), wf.getsampwidth()
        self._ensure_player(framerate, channels, sampwidth)
        silence_ms = 300
        silence_frames = bytes(int(framerate * channels * sampwidth * silence_ms / 1000))
        self._player_proc.stdin.write(silence_frames)
        self._player_proc.stdin.flush()

        logger.info("Warmup complete: %.0fms (gen %.0fms + post %.0fms)",
                    (time.monotonic() - stage_start) * 1000, gen_ms, post_ms)

    def wait_idle(self) -> None:
        """Blocks until every sentence enqueued so far has been generated
        and written to the player. CLI one-shot mode only — call
        close_player() afterward to actually wait for playback to finish."""
        self._gen_queue.join()
        self._play_queue.join()

    def speak_all(self, texts: list) -> None:
        if not texts:
            return
        logger.info("Batch received (%d strings). Enqueued for continuous playback.", len(texts))
        for text in texts:
            self._gen_queue.put((next(self._seq_counter), text))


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
    if _shutting_down.is_set():
        return  # already shutting down; a second signal shouldn't interrupt cleanup again
    _shutting_down.set()
    sys.stderr = open(os.devnull, "w")
    raise KeyboardInterrupt


def serve(port: int, reference_clip: str = None, device: str = None) -> None:
    signal.signal(signal.SIGINT, _raise_keyboard_interrupt)
    signal.signal(signal.SIGTERM, _raise_keyboard_interrupt)

    tts = JohnnyChatterboxTTS(reference_clip=reference_clip, device=device)
    logger.info("Startup time: %.0fms", (time.monotonic() - _startup_start) * 1000)

    tts.warmup()

    _SpeakRequestHandler.tts = tts
    server = ThreadingHTTPServer(("127.0.0.1", port), _SpeakRequestHandler)
    logger.info("Ready. Listening on http://127.0.0.1:%d/speak", port)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    logger.info("Stopping Text-to-Speech (Chatterbox)...")
    server.server_close()
    tts.stop_player()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument("--serve", type=int, nargs="?", const=8765, default=None)
    parser.add_argument("--reference", default=None, help="Path to a voice reference WAV for cloning")
    parser.add_argument("--device", default=None, choices=["cpu", "cuda"],
                         help="Inference device (default: auto-detect, cuda if available)")
    parser.add_argument("texts", nargs="*")
    args = parser.parse_args()

    if args.serve is not None:
        serve(args.serve, reference_clip=args.reference, device=args.device)
    else:
        if not args.texts:
            print(
                "Usage:\n"
                "  python tts_chatterbox_server.py \"Sentence one\" \"Sentence two\" ... [--reference clip.wav] [--device cpu|cuda]\n"
                "  python tts_chatterbox_server.py --serve [port] [--reference clip.wav] [--device cpu|cuda]"
            )
            sys.exit(1)

        logger.info("Stage 0 (Startup): %.0fms", (time.monotonic() - _startup_start) * 1000)

        tts = JohnnyChatterboxTTS(reference_clip=args.reference, device=args.device)
        tts.speak_all(args.texts)
        tts.wait_idle()
        tts.close_player()
