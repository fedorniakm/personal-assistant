# SETUP:
#
# Start server (webhook URL is where each finished transcript gets POSTed):
# /home/gabdalfy/ai/johnny_the_construct/stt/venv/bin/python johnny_stt_server.py --webhook http://127.0.0.1:9000/transcript
#
# It spawns and manages its own whisper-server subprocess (model loaded once,
# stays warm) on 127.0.0.1:8766 by default — no separate process to start.
#
# Each POST to your webhook has JSON body: {"text": "...", "language": "english"}
# (language is whisper's detected full name, e.g. "english"/"ukrainian", not an ISO code)

import time
_startup_start = time.monotonic()

import os
import sys
import json
import queue
import logging
import argparse
import threading
import subprocess
import signal
import wave
import io
from types import ModuleType

# Python 3.14 pkg_resources fallback — webrtcvad imports pkg_resources just
# to read its own package version, but setuptools no longer ships it.
try:
    import pkg_resources
except ImportError:
    mock_pkg = ModuleType("pkg_resources")
    class MockDist: version = "2.0.10"
    mock_pkg.get_distribution = lambda name: MockDist()
    sys.modules["pkg_resources"] = mock_pkg

import re

import numpy as np
import sounddevice as sd
import webrtcvad
import requests

logging.basicConfig(
    level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s",
    stream=sys.stdout,  # not the default stderr — see _raise_keyboard_interrupt below
)
logger = logging.getLogger("johnny_stt")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(BASE_DIR, "models", "ggml-medium.bin")

# Matches whisper's non-speech event tags, e.g. "[BLANK_AUDIO]", "(clapping)"
_NON_SPEECH_TAG_RE = re.compile(r"^[\[(].*[\])]$")

SAMPLE_RATE = 16000            # whisper's native rate; PipeWire resamples the mic to this
FRAME_MS = 30                  # webrtcvad requires 10/20/30ms frames
FRAME_SAMPLES = SAMPLE_RATE * FRAME_MS // 1000
VAD_AGGRESSIVENESS = 2         # 0-3, higher = more aggressive about filtering non-speech
MIN_SPEECH_MS = 250            # ignore blips shorter than this
MIN_SILENCE_MS = 600           # how long a pause must be before an utterance is considered done
SPEECH_PAD_MS = 200            # padding kept before/after detected speech, avoids clipping word onsets


class WhisperServerProcess:
    """Spawns and owns a whisper-server child process (model loaded once)."""

    def __init__(self, model_path: str, port: int, language: str = "auto"):
        self.port = port
        self.base_url = f"http://127.0.0.1:{port}"
        cmd = [
            "whisper-server",
            "--model", model_path,
            "--host", "127.0.0.1",
            "--port", str(port),
            "--language", language,
        ]
        self._proc = subprocess.Popen(
            cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
        )
        self._wait_until_ready()

    def _wait_until_ready(self, timeout_s: float = 120.0) -> None:
        deadline = time.monotonic() + timeout_s
        while time.monotonic() < deadline:
            if self._proc.poll() is not None:
                raise RuntimeError(f"whisper-server exited early (code {self._proc.returncode})")
            try:
                requests.get(self.base_url, timeout=1)
                return
            except requests.exceptions.RequestException:
                time.sleep(0.2)
        raise RuntimeError("whisper-server did not become ready in time")

    def transcribe(self, wav_bytes: bytes) -> dict:
        # verbose_json (not json) is required to get detected_language back —
        # plain json only returns {"text": ...}
        response = requests.post(
            f"{self.base_url}/inference",
            files={"file": ("utterance.wav", wav_bytes, "audio/wav")},
            data={"response_format": "verbose_json"},
            timeout=60,
        )
        response.raise_for_status()
        return response.json()

    def stop(self) -> None:
        self._proc.terminate()
        try:
            self._proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            self._proc.kill()


def _pcm16_to_wav_bytes(pcm_frames: list, sample_rate: int) -> bytes:
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)  # int16
        wav_file.setframerate(sample_rate)
        wav_file.writeframes(b"".join(pcm_frames))
    return buffer.getvalue()


class MicListener:
    """Captures the default mic, segments speech into utterances via VAD,
    transcribes each via whisper-server, and POSTs the result to a webhook."""

    def __init__(self, whisper: WhisperServerProcess, webhook_url: str):
        self.whisper = whisper
        self.webhook_url = webhook_url
        self.vad = webrtcvad.Vad(VAD_AGGRESSIVENESS)

        self._audio_queue = queue.Queue()
        self._transcribe_queue = queue.Queue()
        self._stop = threading.Event()

    def _audio_callback(self, indata, frames, time_info, status):
        if status:
            logger.warning("Audio input status: %s", status)
        self._audio_queue.put(bytes(indata))

    def _vad_worker(self):
        """Consumes raw frames, tracks speech/silence, emits complete utterances."""
        padding_frames = SPEECH_PAD_MS // FRAME_MS
        min_speech_frames = MIN_SPEECH_MS // FRAME_MS
        min_silence_frames = MIN_SILENCE_MS // FRAME_MS

        ring_buffer = []          # pre-speech padding, holds last N frames while not speaking
        utterance_frames = []     # frames belonging to the current in-progress utterance
        speaking = False
        silence_run = 0
        speech_frame_count = 0

        while not self._stop.is_set():
            try:
                frame = self._audio_queue.get(timeout=0.5)
            except queue.Empty:
                continue

            is_speech = self.vad.is_speech(frame, SAMPLE_RATE)

            if not speaking:
                ring_buffer.append(frame)
                if len(ring_buffer) > padding_frames:
                    ring_buffer.pop(0)
                if is_speech:
                    speaking = True
                    silence_run = 0
                    speech_frame_count = 1
                    utterance_frames = list(ring_buffer)
                continue

            utterance_frames.append(frame)
            if is_speech:
                silence_run = 0
                speech_frame_count += 1
            else:
                silence_run += 1
                if silence_run >= min_silence_frames:
                    speaking = False
                    ring_buffer = []
                    if speech_frame_count >= min_speech_frames:
                        self._transcribe_queue.put(utterance_frames)
                    utterance_frames = []

    def _transcribe_worker(self):
        while not self._stop.is_set():
            try:
                frames = self._transcribe_queue.get(timeout=0.5)
            except queue.Empty:
                continue

            start = time.monotonic()
            wav_bytes = _pcm16_to_wav_bytes(frames, SAMPLE_RATE)
            duration_ms = len(wav_bytes) / (SAMPLE_RATE * 2) * 1000

            try:
                result = self.whisper.transcribe(wav_bytes)
            except Exception:
                logger.exception("Transcription failed for a %.0fms utterance", duration_ms)
                continue

            text = (result.get("text") or "").strip()
            language = result.get("language")  # e.g. "english", "ukrainian"
            elapsed_ms = (time.monotonic() - start) * 1000
            if not text:
                logger.info("Utterance (%.0fms audio) had no transcribable speech (%.0fms)", duration_ms, elapsed_ms)
                continue

            # Whisper emits these for non-speech audio events instead of words
            # (e.g. "[BLANK_AUDIO]", "[SONIDO]", "(radio chatter)", "(keyboard
            # clicking)") — not real spoken content, so don't forward them as
            # if they were. TODO: these could be a useful signal on their own
            # (ambient sound/event detection) — wire up a separate event
            # channel for them later instead of just dropping them.
            if _NON_SPEECH_TAG_RE.match(text):
                logger.info('Ignored non-speech tag (%.0fms audio, %.0fms, %s): "%s"', duration_ms, elapsed_ms, language, text)
                continue

            logger.info('Transcribed (%.0fms audio, %.0fms, %s): "%s"', duration_ms, elapsed_ms, language, text)
            self._post_webhook(text, language)

    def _post_webhook(self, text: str, language: str) -> None:
        try:
            requests.post(self.webhook_url, json={"text": text, "language": language}, timeout=10)
        except Exception:
            logger.exception('Failed to POST transcript to webhook: "%s"', text)

    def run(self) -> None:
        vad_thread = threading.Thread(target=self._vad_worker, daemon=True)
        transcribe_thread = threading.Thread(target=self._transcribe_worker, daemon=True)
        vad_thread.start()
        transcribe_thread.start()

        # The try wraps the whole `with` block (not just the sleep loop)
        # because a second, redundant signal (SIGINT from Ctrl+C hitting the
        # whole process group, then SIGTERM from the launcher's terminate())
        # can land while sd.RawInputStream.__exit__ is stopping the audio
        # stream — outside a narrower try, that would escape as a traceback.
        try:
            with sd.RawInputStream(
                samplerate=SAMPLE_RATE,
                blocksize=FRAME_SAMPLES,
                dtype="int16",
                channels=1,
                callback=self._audio_callback,
            ):
                logger.info("Listening on default microphone (%dHz, %dms frames)", SAMPLE_RATE, FRAME_MS)
                while True:
                    time.sleep(1)
        except KeyboardInterrupt:
            pass
        logger.info("Stopping Speech-to-Text...")
        self._stop.set()


_shutting_down = threading.Event()


def _raise_keyboard_interrupt(signum, frame):
    # SIGTERM (what `kill`/pkill and process managers send by default, unlike
    # Ctrl+C's SIGINT) otherwise kills the process immediately with no cleanup
    # — leaving the whisper-server child orphaned. Routing it through the same
    # KeyboardInterrupt path as Ctrl+C means one cleanup path handles both.
    if _shutting_down.is_set():
        return  # already shutting down; a second signal shouldn't interrupt cleanup again
    _shutting_down.set()
    # Any later error/warning noise (ours or CPython's own internals) gets
    # silently swallowed from here on — our own logging goes to stdout
    # (configured above), so intentional "Stopping..." messages still show.
    sys.stderr = open(os.devnull, "w")
    raise KeyboardInterrupt


def main():
    # Both routed through the same guarded handler — Python's own default
    # SIGINT handling would otherwise raise an unguarded second
    # KeyboardInterrupt if Ctrl+C fires again during interpreter shutdown.
    signal.signal(signal.SIGINT, _raise_keyboard_interrupt)
    signal.signal(signal.SIGTERM, _raise_keyboard_interrupt)

    parser = argparse.ArgumentParser(description="Johnny STT server — listens to the default mic, POSTs transcripts to a webhook.")
    parser.add_argument("--webhook", required=True, help="URL to POST each transcript to, e.g. http://127.0.0.1:9000/transcript")
    parser.add_argument("--whisper-port", type=int, default=8766, help="Port for the internal whisper-server process")
    parser.add_argument("--language", default="auto", help="Language for whisper-server (default: auto-detect)")
    args = parser.parse_args()

    logger.info("Stage 0 (Startup): %.0fms", (time.monotonic() - _startup_start) * 1000)

    logger.info("Starting whisper-server on port %d with model %s", args.whisper_port, MODEL_PATH)
    whisper = WhisperServerProcess(MODEL_PATH, args.whisper_port, language=args.language)
    logger.info("whisper-server ready")

    listener = MicListener(whisper, args.webhook)
    try:
        listener.run()
    finally:
        whisper.stop()


if __name__ == "__main__":
    main()
