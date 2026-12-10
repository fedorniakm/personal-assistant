#!/usr/bin/env python3
# Takes over the terminal and displays the live chat log (llm/chats/chat*.txt)
# as Cyberpunk 2077-style message bubbles — Max's messages on the right
# (cyan), Johny's on the left (amber), GENERAL/system messages centered and
# dim. It tails whichever chat*.txt file is newest at startup and redraws
# as new lines get appended. The bottom line is a text field: Enter sends
# the typed text to Johnny's LLM like a spoken transcript (the LLM logs it
# as Max, so it shows up as a normal bubble). Esc or Ctrl+C quits.
#
# Meant to run in its own terminal, started after ./johnny_the_construct is
# already up and has created a chat log (johnny_llm_server.py creates one
# fresh on every start).
#
# Usage:
#   ./johnny_chat_viewer.py
#   ./johnny_chat_viewer.py --file /path/to/specific/chat.txt --send-url http://127.0.0.1:8768/

import argparse
import curses
import glob
import json
import os
import textwrap
import time
import urllib.error
import urllib.request

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CHATS_DIR = os.path.join(BASE_DIR, "llm", "chats")
DEFAULT_SEND_URL = "http://127.0.0.1:8768/"

FIND_FILE_TIMEOUT_S = 30.0
POLL_INTERVAL_S = 0.3

MAX_BUBBLE_FRACTION = 0.65  # a bubble never takes more than this much of terminal width


def find_latest_chat_file(chats_dir: str) -> str:
    files = glob.glob(os.path.join(chats_dir, "chat*.txt"))
    if not files:
        return None
    return max(files, key=os.path.getmtime)


def wait_for_chat_file(chats_dir: str, timeout_s: float) -> str:
    deadline = time.monotonic() + timeout_s
    path = find_latest_chat_file(chats_dir)
    while path is None and time.monotonic() < deadline:
        time.sleep(0.5)
        path = find_latest_chat_file(chats_dir)
    return path


def parse_chat_line(line: str):
    line = line.rstrip("\n")
    if not line.strip() or ": " not in line:
        return None
    sender, text = line.split(": ", 1)
    return sender, text


def render_bubble(sender: str, text: str, term_width: int, side: str):
    """Returns a list of plain-text lines representing one chat bubble,
    already left/right/center-positioned to fit term_width."""
    max_content_width = max(10, int(term_width * MAX_BUBBLE_FRACTION) - 4)
    wrapped = textwrap.wrap(text, width=max_content_width) or [""]
    content_width = max(len(l) for l in wrapped)
    bubble_width = content_width + 4

    top = "┌" + "─" * (bubble_width - 2) + "┐"
    bottom = "└" + "─" * (bubble_width - 2) + "┘"
    body = [f"│ {l.ljust(content_width)} │" for l in wrapped]

    if side == "right":
        pad = max(0, term_width - bubble_width)
        label = sender.rjust(bubble_width)
    elif side == "left":
        pad = 0
        label = sender.ljust(bubble_width)
    else:
        pad = max(0, (term_width - bubble_width) // 2)
        label = sender.center(bubble_width)

    lines = [" " * pad + label, " " * pad + top]
    lines += [" " * pad + b for b in body]
    lines.append(" " * pad + bottom)
    return lines


class ChatTail:
    """Reads a chat log file's existing content, then tails new lines
    appended to it (poll-based — simplest cross-platform way with no
    extra dependency)."""

    def __init__(self, path: str):
        self.path = path
        self._file = open(path, "r", encoding="utf-8")
        self.messages = []
        self._consume_available()

    def _consume_available(self) -> bool:
        """Reads any new complete lines. Returns True if anything new arrived."""
        got_new = False
        for line in self._file:
            parsed = parse_chat_line(line)
            if parsed:
                self.messages.append(parsed)
                got_new = True
        return got_new

    def poll(self) -> bool:
        return self._consume_available()


def _side_for(sender: str) -> str:
    if sender == "Max":
        return "right"
    if sender == "GENERAL":
        return "center"
    return "left"  # Johny, or anything else — default to the "other person" side


def _color_pair_for(sender: str) -> int:
    if sender == "Max":
        return 1
    if sender == "GENERAL":
        return 3
    if sender == "Alt":
        return 5
    return 2  # Johny


def _setup_colors():
    curses.start_color()
    curses.use_default_colors()
    if curses.COLORS >= 256:
        cyan, amber, dim, dark_red = 51, 208, 244, 88
    else:
        cyan, amber, dim, dark_red = curses.COLOR_CYAN, curses.COLOR_YELLOW, curses.COLOR_WHITE, curses.COLOR_RED
    curses.init_pair(1, cyan, -1)
    curses.init_pair(2, amber, -1)
    curses.init_pair(3, dim, -1)
    curses.init_pair(4, curses.COLOR_RED, -1)  # header bar
    curses.init_pair(5, dark_red, -1)  # Alt


def send_message(url: str, text: str):
    """POSTs typed text to the LLM the same way STT posts a transcript.
    Returns None on success, or a short error string for the footer."""
    req = urllib.request.Request(
        url, data=json.dumps({"text": text}).encode("utf-8"),
        headers={"Content-Type": "application/json"},
    )
    try:
        urllib.request.urlopen(req, timeout=2).close()  # LLM answers 202 at once, works in the background
        return None
    except (urllib.error.URLError, OSError) as e:
        return f"send failed: {getattr(e, 'reason', e)}"


def handle_key(buf: str, key):
    """Applies one get_wch() key to the input buffer.
    Returns (new_buf, text_to_send_or_None, quit)."""
    if key in ("\n", "\r", curses.KEY_ENTER):
        text = buf.strip()
        return "", (text or None), False
    if key == "\x1b":  # Esc
        return buf, None, True
    if key in (curses.KEY_BACKSPACE, "\x7f", "\b"):
        return buf[:-1], None, False
    if key == "\x15":  # Ctrl+U clears the line, like in a shell
        return "", None, False
    if isinstance(key, str) and key.isprintable():
        return buf + key, None, False
    return buf, None, False  # arrows, function keys, other control chars: ignored


def _draw(stdscr, tail: ChatTail, chat_path: str, input_buf: str = "", status: str = None):
    stdscr.erase()
    height, width = stdscr.getmaxyx()

    # addstr on the terminal's very last cell (bottom-right corner) always
    # raises curses.error even though the write itself succeeds — a
    # long-standing curses quirk, not a real failure. Both header (if the
    # terminal is only 1 row tall) and footer can hit this, so both are guarded.
    header = " JOHNY <3 "
    stdscr.attron(curses.color_pair(4) | curses.A_REVERSE | curses.A_BOLD)
    try:
        stdscr.addstr(0, 0, header.center(width)[:width])
    except curses.error:
        pass
    stdscr.attroff(curses.color_pair(4) | curses.A_REVERSE | curses.A_BOLD)

    footer = f" {status} " if status else f" watching {os.path.basename(chat_path)} — type + Enter to send, Esc to quit "
    if height > 1:
        footer_attr = curses.color_pair(4) if status else (curses.color_pair(3) | curses.A_DIM)
        stdscr.attron(footer_attr)
        try:
            stdscr.addstr(height - 1, 0, footer.center(width)[:width])
        except curses.error:
            pass
        stdscr.attroff(footer_attr)

    # Input line just above the footer; shows the tail of the text if it's wider than the terminal.
    prompt = "> "
    input_row = height - 2
    shown = input_buf[-max(0, width - len(prompt) - 1):] if width > len(prompt) + 1 else ""
    if input_row > 0:
        try:
            stdscr.addstr(input_row, 0, (prompt + shown)[:width], curses.color_pair(1) | curses.A_BOLD)
        except curses.error:
            pass

    available_height = max(0, height - 3)  # minus header, input line and footer

    all_lines = []  # list of (text, color_pair)
    for sender, text in tail.messages:
        side = _side_for(sender)
        color = _color_pair_for(sender)
        for line in render_bubble(sender, text, width, side):
            all_lines.append((line, color))
        all_lines.append(("", 0))  # blank line between bubbles

    visible = all_lines[-available_height:] if available_height else []
    for i, (line, color) in enumerate(visible):
        row = 1 + i
        attr = curses.color_pair(color) | (curses.A_DIM if color in (3, 5) else 0)
        try:
            stdscr.addstr(row, 0, line[:width], attr)
        except curses.error:
            pass  # writing to the very last cell can raise on some terminals — harmless

    if input_row > 0:
        try:
            stdscr.move(input_row, min(len(prompt) + len(shown), width - 1))  # leave the cursor in the text field
        except curses.error:
            pass
    stdscr.refresh()


def main(stdscr, chat_path: str, send_url: str):
    try:
        curses.curs_set(1)
    except curses.error:
        pass  # some terminals can't show/hide the cursor
    try:
        curses.set_escdelay(25)  # default 1s wait to tell Esc from an escape sequence makes Esc feel broken
    except AttributeError:
        pass
    stdscr.keypad(True)
    stdscr.timeout(int(POLL_INTERVAL_S * 1000))
    _setup_colors()

    tail = ChatTail(chat_path)
    input_buf, status = "", None
    _draw(stdscr, tail, chat_path, input_buf, status)

    while True:
        try:
            key = stdscr.get_wch()  # str for characters (incl. Cyrillic), int for special keys
        except curses.error:  # timeout — poll for new chat lines
            if tail.poll():
                _draw(stdscr, tail, chat_path, input_buf, status)
            continue
        if key == curses.KEY_RESIZE:
            _draw(stdscr, tail, chat_path, input_buf, status)
            continue
        input_buf, to_send, quit_ = handle_key(input_buf, key)
        if quit_:
            break
        status = None
        if to_send:
            status = send_message(send_url, to_send)
            if status:
                input_buf = to_send  # keep the text so it can be resent once the LLM is up
        _draw(stdscr, tail, chat_path, input_buf, status)


def run(chat_path: str, send_url: str = DEFAULT_SEND_URL) -> None:
    """Public entry point — takes over the current terminal until the user
    presses Esc (or the process receives SIGINT), then returns normally with
    the terminal restored (curses.wrapper guarantees cleanup via try/finally,
    even if a signal-driven exception unwinds through it)."""
    curses.wrapper(main, chat_path, send_url)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Live Cyberpunk-style chat bubble viewer for Johnny's chat log.")
    parser.add_argument("--file", default=None, help="Specific chat log file to watch (default: the newest one in llm/chats/)")
    parser.add_argument("--send-url", default=DEFAULT_SEND_URL, help="Where typed messages are POSTed (Johnny's LLM)")
    args = parser.parse_args()

    chat_path = args.file or wait_for_chat_file(CHATS_DIR, FIND_FILE_TIMEOUT_S)
    if not chat_path or not os.path.exists(chat_path):
        print(f"No chat log found in {CHATS_DIR} — start ./johnny_the_construct first.")
        raise SystemExit(1)

    run(chat_path, args.send_url)
