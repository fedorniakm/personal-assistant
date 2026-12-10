#!/usr/bin/env python3
# Takes over the terminal and displays the live chat log (llm/chats/chat*.txt)
# as Cyberpunk 2077-style message bubbles — Max's messages on the right
# (cyan), Johny's on the left (amber), GENERAL/system messages centered and
# dim. Read-only viewer: it tails whichever chat*.txt file is newest at
# startup and redraws as new lines get appended.
#
# Meant to run in its own terminal, started after ./johnny_the_construct is
# already up and has created a chat log (johnny_llm_server.py creates one
# fresh on every start).
#
# Usage:
#   ./johnny_chat_viewer.py
#   ./johnny_chat_viewer.py --file /path/to/specific/chat.txt

import argparse
import curses
import glob
import os
import textwrap
import time

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CHATS_DIR = os.path.join(BASE_DIR, "llm", "chats")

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


def _draw(stdscr, tail: ChatTail, chat_path: str):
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

    footer = f" watching {os.path.basename(chat_path)} — press q to quit "
    if height > 1:
        stdscr.attron(curses.color_pair(3) | curses.A_DIM)
        try:
            stdscr.addstr(height - 1, 0, footer.center(width)[:width])
        except curses.error:
            pass
        stdscr.attroff(curses.color_pair(3) | curses.A_DIM)

    available_height = max(0, height - 2)  # minus header and footer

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

    stdscr.refresh()


def main(stdscr, chat_path: str):
    curses.curs_set(0)
    stdscr.nodelay(True)
    stdscr.timeout(int(POLL_INTERVAL_S * 1000))
    _setup_colors()

    tail = ChatTail(chat_path)
    _draw(stdscr, tail, chat_path)

    while True:
        ch = stdscr.getch()
        if ch in (ord("q"), ord("Q")):
            break
        if ch == curses.KEY_RESIZE:
            _draw(stdscr, tail, chat_path)
            continue
        if ch == -1:  # timeout — poll for new chat lines
            if tail.poll():
                _draw(stdscr, tail, chat_path)


def run(chat_path: str) -> None:
    """Public entry point — takes over the current terminal until the user
    presses 'q' (or the process receives SIGINT), then returns normally with
    the terminal restored (curses.wrapper guarantees cleanup via try/finally,
    even if a signal-driven exception unwinds through it)."""
    curses.wrapper(main, chat_path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Live Cyberpunk-style chat bubble viewer for Johnny's chat log.")
    parser.add_argument("--file", default=None, help="Specific chat log file to watch (default: the newest one in llm/chats/)")
    args = parser.parse_args()

    chat_path = args.file or wait_for_chat_file(CHATS_DIR, FIND_FILE_TIMEOUT_S)
    if not chat_path or not os.path.exists(chat_path):
        print(f"No chat log found in {CHATS_DIR} — start ./johnny_the_construct first.")
        raise SystemExit(1)

    run(chat_path)
