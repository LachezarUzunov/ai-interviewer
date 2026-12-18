# Observations on Hermes Agent

Notes from building a voice mock-interview agent on Hermes in one week (12–18.12.2026):
Telegram gateway, local faster-whisper STT, one skill, one custom stdio MCP server with 8 tools.
Each item says what happened, why it matters, and what I changed.

## 1. A rule in SKILL.md is not a guarantee

**What happened.** The skill said: at the start of a session, call `get_history` and
`get_weaknesses` and tell the candidate which weaknesses repeat. The agent repeatedly skipped those
calls and went straight to the first question.

**Change.** `start_session` now returns `top_weaknesses` (code, label, sessions with the issue,
completed sessions) in its result. The agent has to call `start_session` anyway, so the data is
always in context, and the skill only says how to phrase it.

**Takeaway.** Behaviour that the product depends on should be enforced by tool design (return
the data from a call that cannot be skipped, or refuse with `INVALID_STATE`), not by instructions.
The prompt decides *how*; the server guarantees *that*. I apply the same idea elsewhere:
`end_session` refuses a session with no evaluations, and `save_evaluation` takes all turns in one
call and returns `unevaluated_turn_ids`.

## 2. Two memories, one of them wrong

**What happened.** In a test with an empty database, the agent told me which weaknesses I
"keep repeating". The data did not exist in SQLite. The cause was context from an earlier
interview in the same Telegram chat; Hermes' built-in memory (`MEMORY.md`) was a second risk.

**Change.** Every interview starts with `/new`. Hermes' built-in memory and user profile are
disabled for this agent, so the only memory of past interviews is SQLite, read through tools.

**Takeaway.** Agent memory and domain data need a clear owner. Conversational memory is fine for
"what did we talk about"; it must not be a source for claims the product makes to the user
("in 3 of 4 interviews"), because those must be countable and auditable.

## 3. Self-improvement saved a fragile workaround

**What happened.** Voice worked from day one, but not for the reason I thought. Hermes' own
environment did not have `faster-whisper`. The agent had installed it itself through the
terminal tool, transcribed the audio, and saved that procedure to `MEMORY.md` as a learned fact.
The terminal command was auto-approved by smart approval. I found it only when voice broke.

**Changes.** STT dependencies installed properly (item 4); the stale entry removed from memory;
the Telegram platform limited to the toolsets the interview needs (terminal, browser, file and
code tools disabled); the skill directory made read-only (`chmod a-w`) because the agent also
tried to edit SKILL.md through `skill_manage`.

**Takeaway.** Self-improvement is a write path that needs the same review as code. Here it
turned a one-off, privilege-escalating workaround into a persistent "skill", and hid a broken
installation. For a product agent I would want: memory/skill writes behind approval or a review
queue, a per-platform allowlist of toolsets by default, and smart approval off for anything that
installs packages.

## 4. STT dependencies are not shipped or pinned

- `faster-whisper` had to be installed into Hermes' own uv venv
  (`~/.hermes/installs/.../venv`, no `pip` inside; installed with Hermes' bundled `uv`).
- `av` 19 broke `faster-whisper` 1.2.1 at import; pinning `av<16` fixed it.
- `hermes update` may recreate the venv and remove both. <!-- VERIFY or soften -->

**Suggestion.** If local STT is the default provider, ship it as an optional extra with pinned
versions, and make `hermes doctor` check that the configured STT provider can actually load.

## 5. Language detection on Bulgarian

Whisper auto-detect classified Bulgarian voice messages as Slovene. Fixed with
`stt.language: bg` and the `small` model (`base` was too weak for technical answers). Because
`stt.language` is global, not per session, switching BG→EN mid-interview is not possible on one
install, so I cut it. `stt.local.initial_prompt` with the expected terms ("Интервю за frontend позиция. React,
TypeScript, TanStack Query, Zustand, Laravel, ...") helped somewhat, but terms are still mangled
("TanStack" → "Tensta"), so the skill treats STT errors as non-issues. A static prompt also cannot
follow the job posting; setting it per session from the posting's stack would be the next step.

## 6. MCP integration details that matter for tool design

- **Tools load lazily through `tool_search`.** The model does not see all tool schemas up front,
  so the skill names every tool exactly (`mcp__interview__save_turn`) and says when to call it.
- **The model gets text content, not `structuredContent`.** The server returns both, and the
  text block is the same JSON, so the agent can parse it. `outputSchema` is useful for tests
  and other clients, not for Hermes.
- **`tools.include` works well** as a per-server allowlist. With a 100+ tool server this, plus
  lazy loading, is what keeps the context small; it also means tool *names and descriptions* do
  most of the routing work.
- **Error hints are read.** `INVALID_STATE` with a `hint` ("ask the candidate before passing
  `abandon_active: true`") reached the agent and it followed it.

## 7. What worked well

- Garbled transcripts: when STT produced nonsense, the agent asked the candidate to repeat
  instead of saving or evaluating it (after one SKILL.md rule).
- Telegram gateway and voice notes worked with almost no setup; `MEDIA:<path>` sends the report
  file.
- Skills as plain Markdown are easy to version and review next to the server code.

## Evals and next steps

- **Evaluator evals:** anonymised question/answer fixtures with expected issue codes; report
  recall/precision per code on every rubric or SKILL.md change.
- **Behaviour evals:** scripted sessions that assert the tool-call sequence (every answer saved,
  one `save_evaluation`, `end_session` after it, weaknesses mentioned in the first message).
- **STT eval:** a fixed set of Bulgarian voice clips (technical terms, salary terms, mixed
  BG/EN) to compare models and providers.
- Make the config reproducible: a `hermes/config.example.yaml` plus a setup script that installs
  and pins the STT dependencies.
