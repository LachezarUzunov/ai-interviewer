# AI Interviewer

A voice mock-interview agent for software roles, in Bulgarian and English. It runs on
[Hermes Agent](https://hermes-agent.nousresearch.com/docs) over Telegram, asks questions based on a
real job posting, gives concrete feedback without scores, trains salary negotiation, and remembers
the candidate's recurring weaknesses across sessions.

Phase 0 is a demo: one Hermes skill, one custom MCP server, SQLite. Demo video: `<VIDEO_LINK>`.
Observations on Hermes from building it: [docs/hermes-observations.md](docs/hermes-observations.md).

## Architecture

```mermaid
flowchart LR
  U[Candidate<br/>Telegram, voice or text] --> G[Hermes gateway<br/>local faster-whisper STT]
  G --> A[Hermes agent<br/>+ mock-interviewer skill]
  A -- "stdio, 8 tools" --> M[interview MCP server<br/>TypeScript, zod]
  M --> D[(SQLite<br/>better-sqlite3)]
  M -- Markdown report --> A
  A -- report file + feedback --> U
```

- **Hermes** handles Telegram, speech-to-text and the conversation.
- **`skills/mock-interviewer/SKILL.md`** defines the interview flow, tone, feedback format and the
  exact tool sequence.
- **`interview` MCP server** (`src/`) validates, stores and reads. It contains no LLM calls and no
  network calls.
- **SQLite** holds candidates, job postings, sessions, turns and evaluations. Weaknesses are
  aggregated with plain SQL over a fixed taxonomy of 12 issue codes.

## Tools

Hermes exposes them as `mcp__interview__<tool>`. The agent sees only these 8 (`tools.include`).

| Tool | What it does |
|---|---|
| `save_job_posting` | Stores a pasted job posting with the requirements and stack the agent extracted. |
| `start_session` | Opens a session; refuses a second active one; returns the candidate's `top_weaknesses`. |
| `save_turn` | Records one question and the verbatim answer; the server assigns the sequence. |
| `save_evaluation` | Saves issue codes, strengths and a stronger-answer sketch for all turns in one call. |
| `end_session` | Marks the session completed with a short summary; requires evaluations first. |
| `get_history` | Lists past sessions with their most frequent issue codes. |
| `get_weaknesses` | Aggregates issue codes across completed sessions ("in 3 of 4 interviews"). |
| `export_report` | Renders a deterministic Markdown report from the stored data and returns its path. |

Errors are `isError: true` with `{ error: { code, message, hint } }`, where `code` is one of
`NOT_FOUND`, `INVALID_STATE`, `VALIDATION`, `CONFLICT`. The `hint` tells the agent what to do next
(for example, "Call start_session first"). zod errors become `VALIDATION` with the field path.

## Design principles

- **Deterministic server.** The agent reasons and extracts; the server validates, stores and reads.
  Everything the server does is testable without a model.
- **SQLite is the source of truth** for history and weaknesses. Hermes' built-in memory is disabled
  for this agent, so "you repeated this weakness" can only come from stored data.
- **Critical behaviour lives in the server, not the prompt.** Past weaknesses are returned by
  `start_session` instead of relying on the agent to call `get_weaknesses`
  (see [observations](docs/hermes-observations.md#1-a-rule-in-skillmd-is-not-a-guarantee)).
- **Concrete feedback, no scores.** What is missing, a sketch of a stronger answer, and which
  pattern repeats. There is no numeric field anywhere in the schema.
- **Behaviour only, no emotion inference** (EU AI Act, Art. 5(1)(f)). "The answer had no concrete
  example", never "you seemed nervous".
- **Minimal tool surface.** The agent gets exactly the tools it needs; terminal, browser and file
  toolsets are disabled for the Telegram platform.

## Running it

Requirements: Node 24, a working Hermes install with the Telegram gateway, an OpenRouter (or
compatible) model.

```bash
npm install
npm run build
npm test            # <!-- VERIFY: 141 tests -->
```

Register the server and skill in `~/.hermes/config.yaml` (full example in
`hermes/config.example.yaml`):

```yaml
mcp_servers:
  interview:
    command: /absolute/path/to/node
    args: ["/absolute/path/to/ai-interviewer/dist/index.js"]
    env:
      INTERVIEW_DB_PATH: /absolute/path/to/data/interview.db
      REPORTS_DIR: /absolute/path/to/data/reports
    tools:
      include: [save_job_posting, start_session, save_turn, save_evaluation,
                end_session, get_history, get_weaknesses, export_report]
      prompts: false

skills:
  external_dirs: ["/absolute/path/to/ai-interviewer/skills"]

stt:
  provider: local
  language: bg
  local:
    model: small
    initial_prompt: "Интервю за frontend позиция. React, TypeScript, TanStack Query, Zustand, Laravel."
```
<!-- VERIFY: paste the real block from ~/.hermes/config.yaml; also the keys you used for
     agent.disabled_toolsets and for disabling built-in memory. -->

Then run `hermes gateway run`, send `/new` in Telegram, and ask for an interview.
Inspect the server alone with `npx @modelcontextprotocol/inspector node dist/index.js`.

**Speech-to-text dependency.** Hermes' local STT needs `faster-whisper` in Hermes' own uv
environment, and `av` must be pinned below 16 (`av` 19 breaks `faster-whisper` 1.2.1). See
[observations](docs/hermes-observations.md#4-stt-dependencies-are-not-shipped-or-pinned).
<!-- VERIFY: exact uv command you used -->

## Known limitations

- **One language per installation.** `stt.language` is global in Hermes, and auto-detect classified
  Bulgarian as Slovene, so the language is fixed to `bg`. Switching BG→EN mid-interview is cut.
- **Technical terms in STT.** The `small` model mangles some terms ("TanStack" → "Tensta"), even
  with a term list in `stt.local.initial_prompt`; that list is static, not per posting. The
  skill tells the agent not to penalise STT errors and to ask again when a transcript is garbled.
- **Job postings are pasted as text.** Incoming files over Telegram were not tested.
- **Candidate identity is the Telegram chat ID** read from the session context; there is no auth.
- **No automated evals yet.** The evaluator's quality is checked manually on recorded sessions.
- **The STT setup is fragile.** `hermes update` may wipe the manually installed packages.
- **Filler words** are counted only if the transcript keeps them; Whisper often removes them.

## Next (Phase 1)

- **Evals:** 8–10 anonymised question/answer fixtures with expected issue codes; report recall and
  precision per code, and run them on every SKILL.md or rubric change.
- **Narrowest use case first:** salary negotiation and questions to the employer, tested with
  10–15 people outside IT. The metric is whether they come back without a reminder.
- Better Bulgarian STT (larger or cloud model, term prompt built from the posting's stack), and language switching per session.
- Job posting and CV as files.
- Later: a web version with realtime voice, review of real interviews, behaviour-only voice metrics
  (pace, pauses, filler words).
