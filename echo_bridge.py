# Test-only glue: receives STT's webhook payload ({"text": ..., "language": ...})
# and forwards the text to the TTS server's /speak endpoint ({"texts": [...]})
# so you can talk into the mic and hear it echoed back in Johnny's voice.
#
# Started automatically by ./johnny_the_construct — not meant to be run
# standalone unless you're testing the STT/TTS loop in isolation.
#
# Usage:
#   python3 echo_bridge.py [--port 9000] [--tts-port 8765]

import argparse
import json
import logging
import os
import signal
import sys
import threading
import urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer

logging.basicConfig(
    level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s",
    stream=sys.stdout,  # not the default stderr — see _raise_keyboard_interrupt below
)
logger = logging.getLogger("echo_bridge")

_shutting_down = threading.Event()


def _raise_keyboard_interrupt(signum, frame):
    if _shutting_down.is_set():
        return  # already shutting down; a second signal shouldn't interrupt cleanup again
    _shutting_down.set()
    sys.stderr = open(os.devnull, "w")
    raise KeyboardInterrupt


def make_handler(tts_url: str):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, format, *args):
            pass

        def do_POST(self):
            length = int(self.headers.get("Content-Length", 0))
            payload = json.loads(self.rfile.read(length))
            text = (payload.get("text") or "").strip()
            language = payload.get("language")

            if text:
                body = json.dumps({"texts": [text]}).encode("utf-8")
                req = urllib.request.Request(
                    tts_url, data=body, headers={"Content-Type": "application/json"}, method="POST"
                )
                try:
                    urllib.request.urlopen(req, timeout=5)
                except Exception:
                    logger.exception('Failed to forward to TTS: "%s"', text)

            self.send_response(200)
            self.end_headers()

    return Handler


def main():
    signal.signal(signal.SIGINT, _raise_keyboard_interrupt)
    signal.signal(signal.SIGTERM, _raise_keyboard_interrupt)

    parser = argparse.ArgumentParser(description="Forwards STT transcripts to TTS so you can hear yourself echoed back.")
    parser.add_argument("--port", type=int, default=9000, help="Port for this bridge to listen on")
    parser.add_argument("--tts-port", type=int, default=8765, help="Port the TTS server is listening on")
    args = parser.parse_args()

    tts_url = f"http://127.0.0.1:{args.tts_port}/speak"
    logger.info("Echo bridge listening on http://127.0.0.1:%d/ -> forwarding to %s", args.port, tts_url)
    try:
        HTTPServer(("127.0.0.1", args.port), make_handler(tts_url)).serve_forever()
    except KeyboardInterrupt:
        pass
    logger.info("Stopping Echo Bridge...")


if __name__ == "__main__":
    main()
