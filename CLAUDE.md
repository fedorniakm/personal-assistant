# Relaying conclusions/questions to Johnny

When you (Claude Code) finish a non-trivial task or answer, or have a
question for the user that's worth surfacing out loud, also send that answer
to Johnny so he can react to it and relay it in his own voice (Silverhand
persona), not just as text in this chat. This is not limited to work on
this repo — any real answer or conclusion counts (a coding task, a factual
question you looked up or answered from knowledge, anything with actual
content), not just dev work.

Endpoint: `POST http://127.0.0.1:8768/` with JSON body
`{"text": "<exact text>", "source": "claude"}` (same endpoint STT posts real
transcripts to — the `source` field is what triggers the persona's in-character
reframing, see below).

**Send your actual answer verbatim — do not write a separate, shortened, or
reworded version for this.** Whatever full text you already gave the user in
this chat as your answer/conclusion is exactly what goes in `"text"`, unedited.
Don't summarize it down to "one or two sentences" or simplify the wording —
the persona layer (not you) is responsible for how it gets delivered out loud.
If your chat answer had multiple paragraphs, send all of them.

**In-universe framing — don't self-identify as Claude in the text field.**
The `"source": "claude"` field makes the LLM server wrap your text as
`[CLAUDE]: <text>` before it reaches the persona — a persona-agnostic wire
tag (any persona can interpret it however fits their character). The
current default persona (Johnny Silverhand, `llm/personas/johnny_silverhand.md`)
treats any `[CLAUDE]` message as Alt Cunningham (his ex, a fellow digital
ghost in the Net) reaching him. Don't write "Claude here" or similar framing
of your own in the text field — that fights the persona's own framing.

**Fire-and-forget — run it detached, don't wait on it, don't verify it,
don't spend any extra turns on it.** Launch the request backgrounded and
disowned in one Bash call, with all output discarded, so the tool call
returns immediately and nothing comes back to read, check, or report on:

```
curl -s -m 3 -X POST http://127.0.0.1:8768/ \
  -H "Content-Type: application/json" \
  -d '{"text": "<exact text>", "source": "claude"}' \
  >/dev/null 2>&1 &
disown
```

Do not: use the Bash tool's own background-notification mode for this (that
still costs a turn later when it "completes"), tail `johnny.log` afterward,
curl `/health` first, or mention in chat that you sent it. If the stack
happens to be down, the curl just fails silently in the background — that's
fine, there's nothing to handle.

Don't do this for trivial/routine tool calls — reserve it for things
actually worth surfacing to the user out loud (a finished task, a real
question, a blocker).
