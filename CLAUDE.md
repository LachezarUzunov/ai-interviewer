# CLAUDE.md

AI Interviewer, Phase 0: a mock-interview agent on Hermes Agent (Nous Research) with a custom MCP server, Telegram voice, and memory across sessions. This is a demo for a job application. Deadline: Fri 18.12.2026. Keep scope minimal.

The design (SQLite schema, tool interfaces, issue taxonomy) is in `docs/design.md`. It is the source of truth. Do not change a tool name, a field or a schema without asking first.

## Architecture

- `src/`: the `interview-mcp` server. TypeScript, `@modelcontextprotocol/sdk`, stdio transport, `better-sqlite3`, zod.
- `skills/mock-interviewer/`: the Hermes skill (SKILL.md, agentskills.io format) plus `references/`.
- `evals/`: fixtures and a script that checks whether the evaluator catches the expected issue codes.
- `hermes/config.example.yaml`: an example Hermes config. The real config lives in `~/.hermes/`.

## Hard rules

- **The MCP server is deterministic.** No LLM calls, no network calls. The agent reasons and extracts; the server validates, stores and reads.
- **No numeric scores anywhere.** Feedback is issue codes plus concrete text (what is missing, a stronger answer).
- **No emotion inference.** Describe behaviour only (EU AI Act Art. 5(1)(f)).
- **Never write to stdout** in the server except through the MCP transport. Stdout is the protocol channel. Log to stderr.
- Do not add dependencies beyond `@modelcontextprotocol/sdk`, `better-sqlite3` and `zod`, plus `vitest`, `tsx` and `typescript` for development. Ask first.
- Do not invent Hermes config keys or CLI flags. If unsure, say so and point to https://hermes-agent.nousresearch.com/docs.

## Code layout and conventions

- One file per tool in `src/tools/`. A tool handler is thin: parse input with zod, call `src/repository/`, map the result to output.
- `src/domain/schemas.ts` holds every input and output zod schema. Tools and evals import from there; do not redefine shapes.
- `src/domain/issue-codes.ts` is the single list of issue codes. The seed SQL must match it. A test enforces that.
- `src/repository/` holds plain SQL with prepared statements and has no MCP imports, so it can be tested directly.
- Every tool returns `structuredContent` that matches its `outputSchema` **and** the same JSON as a text content block.
- Errors: throw `ToolError(code, message, hint)` with a code from `NOT_FOUND | INVALID_STATE | VALIDATION | CONFLICT`. The handler wrapper turns it into `isError: true`. zod errors become `VALIDATION`, with the field path in the message.
- Tool descriptions are written for the model: say what the tool does, when to call it, and what to call next. Keep them under 3 sentences.
- SQLite: `foreign_keys = ON`, WAL, migrations applied on startup from `src/db/schema.sql`. Timestamps are ISO-8601 UTC text.
- ESM, strict TypeScript, no `any`. Named exports.

## Language

- Code, comments, commit messages, README and SKILL.md are in English.
- Exception: example interviewer lines and Bulgarian labels (`label_bg`, report headings) are in Bulgarian.

## Commands

- `npm run build`: compile to `dist/`
- `npm run dev`: run the server with tsx (stdio)
- `npm test`: vitest with in-memory SQLite (`:memory:`)
- `npm run eval`: run `evals/run-eval.ts`
- `npm run db:reset`: delete and recreate the local database at `INTERVIEW_DB_PATH`
- Manual tool testing: `npx @modelcontextprotocol/inspector node dist/index.js`

## Environment

- `INTERVIEW_DB_PATH`: SQLite file (default `./data/interview.db`)
- `REPORTS_DIR`: where `export_report` writes Markdown (default `./data/reports`). It must be an absolute path when Hermes runs the server.

## Working style

- Work in small, testable steps. Implement one tool at a time with its tests, then stop and report.
- Before a change that touches more than one tool or the schema, propose it and wait.
- A step is done when `npm run build` and `npm test` pass.
