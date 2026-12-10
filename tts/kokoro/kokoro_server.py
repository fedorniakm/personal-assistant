#!/usr/bin/env python3
# Kokoro base-voice service for johnny_tts_server.py. It is the first voice
# step (text -> neutral speech); johnny_tts_server.py then converts that
# speech into Johnny's voice with RVC.
#
# Runs in its own venv (tts/kokoro/venv): Kokoro needs numpy 2, while the
# RVC stack in the main venv needs numpy 1.26, so they can't share one.
# johnny_tts_server.py starts and stops this process itself.
#
#   POST /        {"text": "...", "voice": "bm_george", "speed": 1.0}  ->  16-bit mono WAV
#   GET  /health  ->  200 once the model is loaded
#
# Setup:  ../../venv/bin/python -m venv venv && venv/bin/pip install -r requirements.txt
# Models: models/kokoro-v1.0.onnx and models/voices-v1.0.bin from
#         https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0

import argparse
import io
import json
import os
import wave
from http.server import BaseHTTPRequestHandler, HTTPServer

import numpy as np
from kokoro_onnx import Kokoro

MODELS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models")


def to_wav_bytes(samples: np.ndarray, sample_rate: int) -> bytes:
    pcm = (np.clip(samples, -1.0, 1.0) * 32767).astype(np.int16)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm.tobytes())
    return buf.getvalue()


class Handler(BaseHTTPRequestHandler):
    kokoro = None  # set in main() before serving

    def log_message(self, format, *args):
        pass

    def _reply(self, code: int, body: bytes, content_type: str) -> None:
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            self._reply(200, b'{"status": "ok"}', "application/json")
        else:
            self._reply(404, b"", "text/plain")

    def do_POST(self):
        try:
            payload = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
            text = (payload.get("text") or "").strip()
            if not text:
                raise ValueError("empty text")
            samples, sample_rate = self.kokoro.create(
                text, voice=payload.get("voice", "bm_george"),
                speed=float(payload.get("speed", 1.0)), lang="en-us",
            )
        except Exception as e:  # bad request or unknown voice: report it, keep serving
            self._reply(400, json.dumps({"error": str(e)}).encode(), "application/json")
            return
        self._reply(200, to_wav_bytes(samples, sample_rate), "audio/wav")


def main():
    parser = argparse.ArgumentParser(description="Kokoro text-to-speech service (base voice for Johnny).")
    parser.add_argument("--port", type=int, default=8770)
    args = parser.parse_args()

    Handler.kokoro = Kokoro(
        os.path.join(MODELS_DIR, "kokoro-v1.0.onnx"),
        os.path.join(MODELS_DIR, "voices-v1.0.bin"),
    )
    server = HTTPServer(("127.0.0.1", args.port), Handler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    server.server_close()


if __name__ == "__main__":
    main()
