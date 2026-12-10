# The "brain" of Johnny — receives transcripts from STT (or Claude/opencode),
# runs them through Hermes-4-14B (served locally via llama-server), streams
# the response sentence-by-sentence to the TTS server as it's generated (not
# waiting for the whole reply — the first sentence can be speaking while the
# model is still writing later ones), and keeps a rolling conversation history.
#
# Manages its own llama-server subprocess (model loaded once, stays warm),
# same pattern as johnny_stt_server.py managing whisper-server.
#
# Usage:
#   ../venv/bin/python johnny_llm_server.py
#
# Exposes POST / (or /transcript) — the target for johnny_stt_server.py's
# --webhook. Body: {"text": ..., "language": ...}
# Also accepts an optional "source" field (e.g. {"text": ..., "source": "claude"})
# — see context.md's "Alt Cunningham" section for how the persona reframes
# messages tagged this way.

import time
_startup_start = time.monotonic()

import os
import sys
import json
import re
import html
import logging
import argparse
import threading
import subprocess
import signal
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import requests

logging.basicConfig(
    level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s",
    stream=sys.stdout,  # not the default stderr — see _raise_keyboard_interrupt below
)
logger = logging.getLogger("johnny_llm")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(BASE_DIR, "models", "NousResearch_Hermes-4-14B-Q6_K_L.gguf")
CONTEXT_FILE = os.path.join(BASE_DIR, "context.md")
PERSONAS_DIR = os.path.join(BASE_DIR, "personas")
CHATS_DIR = os.path.join(BASE_DIR, "chats")

NO_RESPONSE_SENTINEL = "[NO RESPONSE]"
USER_NAME = "Max"


class LlamaServerProcess:
    """Spawns and owns a llama-server child process (model loaded once)."""

    def __init__(self, model_path: str, port: int, ctx_size: int):
        self.port = port
        self.base_url = f"http://127.0.0.1:{port}"
        cmd = [
            "llama-server",
            "-m", model_path,
            "--host", "127.0.0.1",
            "--port", str(port),
            "-c", str(ctx_size),
            "-ngl", "99",     # offload all layers to GPU
            "-fa", "auto",
            "--jinja",        # use the model's own chat template (needed for Hermes' tool-calling format)
            "-rea", "off",    # extended reasoning adds real latency to a voice assistant and isn't needed here;
                              # OutputExtractor is still the reliable safety net if it happens anyway
        ]
        self._proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self._wait_until_ready()

    def _wait_until_ready(self, timeout_s: float = 180.0) -> None:
        deadline = time.monotonic() + timeout_s
        while time.monotonic() < deadline:
            if self._proc.poll() is not None:
                raise RuntimeError(f"llama-server exited early (code {self._proc.returncode})")
            try:
                requests.get(f"{self.base_url}/health", timeout=1)
                return
            except requests.exceptions.RequestException:
                time.sleep(0.3)
        raise RuntimeError("llama-server did not become ready in time")

    def chat_stream(self, messages: list):
        """Yields content deltas as they stream in from /v1/chat/completions."""
        response = requests.post(
            f"{self.base_url}/v1/chat/completions",
            json={"messages": messages, "stream": True},
            stream=True,
            timeout=120,
        )
        response.raise_for_status()
        # llama-server's text/event-stream response never declares a charset,
        # so `requests` falls back to guessing one (usually Latin-1) for
        # decode_unicode=True below — silently mangling any multi-byte UTF-8
        # text (Cyrillic etc.) into mojibake, and occasionally tearing a
        # multi-byte sequence badly enough to break JSON parsing outright.
        response.encoding = "utf-8"
        try:
            for line in response.iter_lines(decode_unicode=True):
                if not line or not line.startswith("data: "):
                    continue
                payload = line[len("data: "):]
                if payload.strip() == "[DONE]":
                    break
                chunk = json.loads(payload)
                delta = chunk.get("choices", [{}])[0].get("delta", {})
                content = delta.get("content")
                if content:
                    yield content
        finally:
            # Lets the caller break out of iteration early (e.g. once a
            # <SEARCH> tag is fully seen, with no need to keep generating)
            # and still promptly free the connection/llama-server slot.
            response.close()

    def stop(self) -> None:
        self._proc.terminate()
        try:
            self._proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            self._proc.kill()


class SentenceBuffer:
    """Accumulates streamed text and yields complete sentences as soon as
    they're detected — lets TTS start speaking before the model finishes
    generating the rest of the response. Guards against splitting on
    initials (e.g. "V.") and decimals (e.g. "3.14"), and doesn't treat "…"
    as a sentence end (matches how the TTS pipeline already treats it)."""

    def __init__(self):
        self._buf = ""

    def feed(self, chunk: str) -> list:
        self._buf += chunk
        sentences = []
        while True:
            end = self._find_sentence_end()
            if end is None:
                break
            sentence = self._buf[:end].strip()
            self._buf = self._buf[end:]
            if sentence:
                sentences.append(sentence)
        return sentences

    def _find_sentence_end(self):
        for m in re.finditer(r'[.!?]+(\s+)', self._buf):
            idx = m.start()
            before = self._buf[:idx]
            after_char = self._buf[m.end():m.end() + 1]
            if re.search(r'(?:^|\s)[A-Z]$', before):
                continue  # likely an initial, e.g. "V."
            if before[-1:].isdigit() and after_char.isdigit():
                continue  # decimal number, e.g. "3.14"
            return m.end()
        return None

    def flush(self) -> str:
        """Call once the stream ends — the model may not end with punctuation."""
        remaining = self._buf.strip()
        self._buf = ""
        return remaining


class OutputExtractor:
    """Hermes 4 sometimes emits its reasoning inline as
    <RESTATE INPUT>...</RESTATE INPUT> <REASONING>...</REASONING>
    <OUTPUT>...</OUTPUT> instead of (or in addition to) llama-server's own
    reasoning_content field — if that happens, only the text inside
    <OUTPUT>...</OUTPUT> is the actual reply; the rest is internal scaffolding
    that must never reach TTS or the chat log. If the response doesn't use
    this format at all (the common/expected case, especially once reasoning
    is disabled server-side), everything passes through with only a small
    (~20 char) buffering delay to confirm that.

    Also recognizes <SEARCH>query</SEARCH> — the model's way of asking for a
    web search instead of answering directly. Unlike the reasoning tags,
    <SEARCH> doesn't have to be the very first thing in the response — Johnny
    often leads with a bit of in-character banter first ("Well, well, well,
    look who's asking about Paris...") before deciding to search, and that
    lead-in text should still be spoken. So plain-mode text keeps streaming
    to speech normally, while continuously watching (with a small holdback
    buffer) for a <SEARCH> tag starting anywhere in it; once seen, everything
    from that point on is buffered silently until the closing tag, and the
    query is captured in `search_query` for the caller to act on."""

    _PEEK_CHARS = 20    # how much to look at before deciding reasoning-tagged vs. normal
    _TAG_HOLDBACK = 20  # tail length held back mid-stream in case a tag is split across chunks
    _SEARCH_TAG = "<SEARCH>"
    _SEARCH_CLOSE_TAG = "</SEARCH>"

    def __init__(self):
        self._buf = ""
        self._mode = None  # None (undecided) | "normal" | "reasoning" | "search"
        self._in_output = False
        self._done = False
        self.search_query = None  # set once a complete <SEARCH>...</SEARCH> is seen

    def feed(self, chunk: str) -> str:
        if self._done:
            return ""

        self._buf += chunk
        out = []

        while True:
            if self._mode is None:
                if len(self._buf) < self._PEEK_CHARS:
                    return "".join(out)
                stripped = self._buf.lstrip()
                if stripped.startswith(self._SEARCH_TAG):
                    self._mode = "search"
                elif stripped.startswith("<"):
                    self._mode = "reasoning"
                else:
                    self._mode = "normal"
                continue

            if self._mode == "normal":
                idx = self._buf.find(self._SEARCH_TAG)
                if idx != -1:
                    out.append(self._buf[:idx])
                    self._buf = self._buf[idx:]  # keep "<SEARCH>..." for the search branch
                    self._mode = "search"
                    continue
                if len(self._buf) > self._TAG_HOLDBACK:
                    out.append(self._buf[:-self._TAG_HOLDBACK])
                    self._buf = self._buf[-self._TAG_HOLDBACK:]
                return "".join(out)

            if self._mode == "search":
                end_idx = self._buf.find(self._SEARCH_CLOSE_TAG)
                if end_idx == -1:
                    return "".join(out)  # keep buffering silently — search mode never speaks
                start_idx = self._buf.find(self._SEARCH_TAG) + len(self._SEARCH_TAG)
                self.search_query = self._buf[start_idx:end_idx].strip()
                self._buf = ""
                self._done = True
                return "".join(out)

            # self._mode == "reasoning"
            if not self._in_output:
                idx = self._buf.find("<OUTPUT>")
                if idx == -1:
                    if len(self._buf) > self._TAG_HOLDBACK:
                        self._buf = self._buf[-self._TAG_HOLDBACK:]
                    return "".join(out)
                self._in_output = True
                self._buf = self._buf[idx + len("<OUTPUT>"):]
                continue

            end_idx = self._buf.find("</OUTPUT>")
            if end_idx != -1:
                out.append(self._buf[:end_idx])
                self._buf = ""
                self._done = True
                return "".join(out)

            if len(self._buf) > self._TAG_HOLDBACK:
                out.append(self._buf[:-self._TAG_HOLDBACK])
                self._buf = self._buf[-self._TAG_HOLDBACK:]
            return "".join(out)

    def flush(self) -> str:
        """Call once the stream ends. Releases whatever's left — either a
        genuinely plain response that never hit the peek threshold, or a
        tagged response that got truncated before its closing tag. A
        <SEARCH> block that never closed is discarded rather than spoken —
        it's clearly not meant to be heard either way."""
        if self._done:
            return ""
        self._done = True
        if self._mode == "search":
            self._buf = ""
            return ""
        release, self._buf = self._buf, ""
        return release


class ChatLog:
    """Plain-text, human-readable transcript of the conversation — separate
    from ConversationHistory, which is the LLM's own working memory. A new
    file is created every server start; nothing is ever read back from it."""

    def __init__(self, chats_dir: str):
        os.makedirs(chats_dir, exist_ok=True)
        timestamp = time.strftime("%Y%m%d_%H%M%S")
        self.path = os.path.join(chats_dir, f"chat{timestamp}.txt")
        self._file = open(self.path, "a", encoding="utf-8", buffering=1)
        self.write("GENERAL", "Chat started.")

    def write(self, sender: str, text: str) -> None:
        # Collapse any embedded newlines/whitespace so one message is always
        # exactly one physical line in the file, even if the model's raw
        # output happens to contain a literal "\n".
        text = " ".join(text.split())
        self._file.write(f"{sender}: {text}\n")
        self._file.flush()

    def close(self) -> None:
        self._file.close()


class ConversationHistory:
    """Rolling window of recent turns. Always appended to, never reordered or
    edited, so llama.cpp's prompt-caching can reuse the unchanged prefix
    instead of reprocessing it on every call."""

    def __init__(self, max_turns: int):
        self.max_turns = max_turns
        self._turns = []

    def add(self, role: str, content: str) -> None:
        self._turns.append({"role": role, "content": content})
        limit = self.max_turns * 2  # user + assistant per turn
        if len(self._turns) > limit:
            self._turns = self._turns[-limit:]

    def build_messages(self, system_prompt: str, new_user_message: str) -> list:
        return (
            [{"role": "system", "content": system_prompt}]
            + self._turns
            + [{"role": "user", "content": new_user_message}]
        )


_ACTION_TAG_RE = re.compile(r'\*[^*]*\*')
_CLAUDE_TAG_RE = re.compile(r'\[CLAUDE\]:?\s*', re.IGNORECASE)


def _strip_action_tags(text: str) -> str:
    """Removes *action description* tags — a common habit of RP-tuned models
    like Hermes. Without this, Piper's phonemizer reads a literal "*" aloud
    as the word "asterisk", and the action text itself isn't meant to be
    spoken as dialogue anyway. Also strips a literal "[CLAUDE]" tag if the
    model echoes it back — it's meant as an input-only marker (see the
    active persona file) telling the model who a message is from, not
    something to repeat in its own spoken reply."""
    text = _ACTION_TAG_RE.sub("", text)
    text = text.replace("*", "")  # catch any stray unpaired asterisk too
    text = _CLAUDE_TAG_RE.sub("", text)
    return re.sub(r"\s+", " ", text).strip()


def _send_to_tts(sentence: str, tts_url: str) -> None:
    sentence = _strip_action_tags(sentence)
    if not sentence:
        return  # sentence was entirely an action tag (e.g. "*scoffs*") — nothing left to say
    if sentence == NO_RESPONSE_SENTINEL:
        logger.info("Staying silent (no response needed)")
        return
    try:
        requests.post(tts_url, json={"texts": [sentence]}, timeout=10)
    except Exception:
        logger.exception('Failed to send sentence to TTS: "%s"', sentence)


_SEARCH_HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
                  "(KHTML, like Gecko) Chrome/124.0 Safari/537.36",
}
_SEARCH_RESULT_RE = re.compile(
    r'class="result__a"[^>]*>(?P<title>.*?)</a>.*?'
    r'class="result__snippet"[^>]*>(?P<snippet>.*?)</a>',
    re.DOTALL,
)
_HTML_TAG_RE = re.compile(r"<[^>]+>")


def _clean_html(fragment: str) -> str:
    return html.unescape(_HTML_TAG_RE.sub("", fragment)).strip()


def web_search(query: str, max_results: int = 5) -> str:
    """Queries DuckDuckGo's HTML results endpoint (no API key needed) and
    returns a plain-text summary of the top results for the model to read,
    or an explanatory message on failure — never raises."""
    try:
        response = requests.post(
            "https://html.duckduckgo.com/html/",
            data={"q": query},
            headers=_SEARCH_HEADERS,
            timeout=10,
        )
        response.raise_for_status()
    except Exception:
        logger.exception('Web search failed for query: "%s"', query)
        return "Search failed — no results available."

    results = []
    for m in _SEARCH_RESULT_RE.finditer(response.text):
        title = _clean_html(m.group("title"))
        snippet = _clean_html(m.group("snippet"))
        if title:
            results.append((title, snippet))
        if len(results) >= max_results:
            break

    if not results:
        return "No search results found."
    return "\n\n".join(f"{i}. {title} — {snippet}" for i, (title, snippet) in enumerate(results, 1))


MAX_SEARCHES_PER_TURN = 1


def _stream_response(llama: LlamaServerProcess, tts_url: str, messages: list, start: float):
    """Streams one chat completion through the extractor/sentence-buffer
    pipeline, sending complete sentences to TTS as they're ready. Returns
    (full_text, search_query, first_sentence_ms) — search_query is None
    unless the model asked to search instead of answering."""
    extractor = OutputExtractor()
    buffer = SentenceBuffer()
    full_response = []
    first_sentence_ms = None

    def handle_released(released: str) -> None:
        nonlocal first_sentence_ms
        if not released:
            return
        full_response.append(released)
        for sentence in buffer.feed(released):
            if first_sentence_ms is None:
                first_sentence_ms = (time.monotonic() - start) * 1000
            _send_to_tts(sentence, tts_url)

    for chunk in llama.chat_stream(messages):
        handle_released(extractor.feed(chunk))
        if extractor.search_query is not None:
            break  # know what we need — no point letting it keep generating
    handle_released(extractor.flush())

    trailing = buffer.flush()
    if trailing:
        if first_sentence_ms is None:
            first_sentence_ms = (time.monotonic() - start) * 1000
        _send_to_tts(trailing, tts_url)

    full_text = "".join(full_response).strip()
    return full_text, extractor.search_query, first_sentence_ms


def process_message(llama: LlamaServerProcess, tts_url: str, history: ConversationHistory,
                     system_prompt: str, text: str, chat_log: ChatLog, source: str = None) -> None:
    if source == "claude":
        chat_log.write("Alt", text)
        llm_text = f"[CLAUDE]: {text}"
    else:
        chat_log.write(USER_NAME, text)
        llm_text = text

    messages = history.build_messages(system_prompt, llm_text)
    start = time.monotonic()

    full_text, search_query, first_sentence_ms = _stream_response(llama, tts_url, messages, start)

    searches_done = 0
    while search_query is not None and searches_done < MAX_SEARCHES_PER_TURN:
        searches_done += 1
        logger.info('Searching: "%s"', search_query)
        chat_log.write("GENERAL", f"Searched: {search_query}")
        results = web_search(search_query)
        messages = messages + [
            {"role": "assistant", "content": f"<SEARCH>{search_query}</SEARCH>"},
            {"role": "user", "content": (
                f'Search results for "{search_query}":\n\n{results}\n\n'
                "Now answer the original message using these results, still fully in "
                "character. Don't mention that you searched unless it comes up naturally."
            )},
        ]
        full_text, search_query, fsm = _stream_response(llama, tts_url, messages, start)
        if fsm is not None:
            first_sentence_ms = fsm

    elapsed_ms = (time.monotonic() - start) * 1000
    logger.info(
        'Response (%.0fms, first sentence %.0fms): "%s"',
        elapsed_ms, first_sentence_ms or elapsed_ms, full_text
    )

    history.add("user", llm_text)
    history.add("assistant", full_text)
    chat_log.write("Johny", full_text)


class _WebhookHandler(BaseHTTPRequestHandler):
    llama = None       # type: LlamaServerProcess
    tts_url = None      # type: str
    history = None      # type: ConversationHistory
    system_prompt = None  # type: str
    chat_log = None      # type: ChatLog
    process_lock = None  # type: threading.Lock — serializes turns so conversation stays in order

    def log_message(self, format, *args):
        pass

    def do_POST(self):
        if self.path not in ("/", "/transcript"):
            self.send_response(404)
            self.end_headers()
            return

        length = int(self.headers.get("Content-Length", 0))
        try:
            payload = json.loads(self.rfile.read(length))
            text = (payload.get("text") or "").strip()
            source = payload.get("source")
            if not text:
                raise ValueError
        except (json.JSONDecodeError, ValueError):
            self.send_response(400)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"error": "expected JSON body: {\\"text\\": \\"...\\"}"}')
            return

        def run():
            with self.process_lock:
                try:
                    process_message(self.llama, self.tts_url, self.history, self.system_prompt, text, self.chat_log, source=source)
                except Exception:
                    logger.exception('Failed to process message: "%s"', text)

        threading.Thread(target=run, daemon=True).start()

        self.send_response(202)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(b'{"status": "accepted"}')


_shutting_down = threading.Event()


def _raise_keyboard_interrupt(signum, frame):
    if _shutting_down.is_set():
        return  # already shutting down; a second signal shouldn't interrupt cleanup again
    _shutting_down.set()
    # Any later error/warning noise (ours or CPython's own internals) gets
    # silently swallowed from here on — our own logging goes to stdout
    # (configured above), so intentional "Stopping..." messages still show.
    sys.stderr = open(os.devnull, "w")
    raise KeyboardInterrupt


def main():
    signal.signal(signal.SIGINT, _raise_keyboard_interrupt)
    signal.signal(signal.SIGTERM, _raise_keyboard_interrupt)

    parser = argparse.ArgumentParser(description="Johnny's brain — runs transcripts through Hermes-4-14B, streams sentences to TTS.")
    parser.add_argument("--port", type=int, default=8768, help="Port for this server's own webhook endpoint")
    parser.add_argument("--llama-port", type=int, default=8767, help="Port for the internal llama-server process")
    parser.add_argument("--tts-url", default="http://127.0.0.1:8765/speak", help="TTS server's /speak endpoint")
    parser.add_argument("--ctx-size", type=int, default=8192, help="Context window size for llama-server")
    parser.add_argument("--history-turns", type=int, default=20, help="Max conversation turns (user+assistant pairs) kept")
    parser.add_argument(
        "--persona", default="johnny_silverhand",
        help="Which persona file (from llm/personas/, without .md) to load — swap character without touching context.md"
    )
    args = parser.parse_args()

    logger.info("Stage 0 (Startup): %.0fms", (time.monotonic() - _startup_start) * 1000)

    with open(CONTEXT_FILE, "r", encoding="utf-8") as f:
        system_prompt = f.read()

    persona_path = os.path.join(PERSONAS_DIR, f"{args.persona}.md")
    with open(persona_path, "r", encoding="utf-8") as f:
        system_prompt += "\n\n" + f.read()
    logger.info("Persona: %s", args.persona)

    logger.info("Starting llama-server on port %d with model %s", args.llama_port, MODEL_PATH)
    llama = LlamaServerProcess(MODEL_PATH, args.llama_port, ctx_size=args.ctx_size)
    logger.info("llama-server ready")

    chat_log = ChatLog(CHATS_DIR)
    logger.info("Chat log: %s", chat_log.path)

    _WebhookHandler.llama = llama
    _WebhookHandler.tts_url = args.tts_url
    _WebhookHandler.history = ConversationHistory(max_turns=args.history_turns)
    _WebhookHandler.system_prompt = system_prompt
    _WebhookHandler.chat_log = chat_log
    _WebhookHandler.process_lock = threading.Lock()

    server = ThreadingHTTPServer(("127.0.0.1", args.port), _WebhookHandler)
    logger.info("Ready. Listening on http://127.0.0.1:%d/", args.port)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    logger.info("Stopping Johnny LLM server...")
    server.server_close()
    llama.stop()
    chat_log.close()


if __name__ == "__main__":
    main()
