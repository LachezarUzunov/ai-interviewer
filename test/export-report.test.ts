import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExportReportOutput } from '../src/domain/schemas.js';
import { exportReportTool } from '../src/tools/export-report.js';
import { addSessionWithStatus, errorOf, POSTING_TEXT, setup, textJson } from './helpers.js';

const REF = 'telegram:1';
let root: string;
let reportsDir: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'interview-mcp-'));
  reportsDir = join(root, 'nested', 'reports');
  vi.stubEnv('REPORTS_DIR', reportsDir);
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

function call(context: ReturnType<typeof setup>, input: Record<string, unknown>): ExportReportOutput {
  const result = exportReportTool.call({ candidate_ref: REF, ...input }, context);
  expect(result.isError).toBeUndefined();
  expect(textJson(result)).toEqual(result.structuredContent);
  return result.structuredContent as ExportReportOutput;
}

/** One completed session with a job posting, a fully evaluated turn and a follow-up without an evaluation. */
function setupFullSession(): ReturnType<typeof setup> {
  const context = setup();
  const { db, repos } = context;
  const candidate = repos.candidates.upsert({ externalRef: REF, displayName: 'Иван' });
  const posting = repos.jobPostings.insert({
    candidateId: candidate.id,
    title: 'Frontend Developer',
    company: 'Acme',
    rawText: POSTING_TEXT,
    requirements: ['React'],
    stack: [],
  });
  addSessionWithStatus(context, REF, []);
  db.prepare('UPDATE sessions SET job_posting_id = ? WHERE id = 1').run(posting.id);
  const turn = { sessionId: 1, phase: 'technical', language: 'bg', answerSource: 'voice' } as const;
  const main = repos.turns.append({ ...turn, question: 'Защо избра\nRedis?', answer: 'Беше бързо.\nТова е.' });
  repos.turns.append({ ...turn, question: 'А Memcached?', answer: 'Не знам.', followUpOf: main.id });
  repos.evaluations.insert({
    turnId: main.id,
    issues: [{ code: 'NO_DECISION_RATIONALE', detail: 'Липсва сравнение.', evidence: 'Беше бързо' }],
    strengths: ['Кратък отговор'],
    strongerAnswer: 'Избрах Redis, защото трябваха TTL и структури от данни.',
    fillerWords: { ъъъ: 3 },
  });
  return context;
}

describe('export_report handler', () => {
  it('writes the Markdown file to REPORTS_DIR and returns its absolute path', () => {
    const output = call(setupFullSession(), { session_id: 1 });
    expect(output.path).toBe(join(reportsDir, 'session-1-bg.md'));
    expect(isAbsolute(output.path)).toBe(true);
    const file = readFileSync(output.path);
    expect(file.toString('utf8')).toBe(output.markdown);
    expect(output.bytes).toBe(file.byteLength);
  });

  it('renders exactly the stored data under the template headings', () => {
    expect(call(setupFullSession(), { session_id: 1 }).markdown).toBe(`# Доклад от пробно интервю

- Кандидат: Иван
- Позиция: Frontend Developer, Acme
- Дата: 2026-01-01
- Вид интервю: смесено

## Обобщение

Кратко обобщение.

## Въпроси и отговори

### 1. Защо избра Redis?

_Техническа част_

**Отговор**

> Беше бързо.
> Това е.

**Силни страни**

- Кратък отговор

**Какво липсва**

- **Не обяснява защо**: Липсва сравнение. (цитат: „Беше бързо“)

**По-силен отговор**

Избрах Redis, защото трябваха TTL и структури от данни.

**Паразитни думи**: ъъъ (3)

### 2. А Memcached?

_Техническа част, уточнение към въпрос 1_

**Отговор**

> Не знам.

_Този отговор не е оценен._

## Повтарящи се модели

Все още няма проблем, който да се повтаря в няколко интервюта.
`);
  });

  it('uses feedback_language by default and the language input when given', () => {
    const context = setupFullSession();
    context.db.exec("UPDATE sessions SET feedback_language = 'en'");
    const english = call(context, { session_id: 1 });
    expect(english.path).toBe(join(reportsDir, 'session-1-en.md'));
    expect(english.markdown).toContain('# Mock interview report');
    expect(english.markdown).toContain('**Does not explain why**');
    expect(call(context, { session_id: 1, language: 'bg' }).markdown).toContain('# Доклад от пробно интервю');
  });

  it('gives the same file when called again', () => {
    const context = setupFullSession();
    expect(call(context, { session_id: 1 })).toEqual(call(context, { session_id: 1 }));
    expect(readdirSync(reportsDir)).toEqual(['session-1-bg.md']);
  });

  it('counts recurring patterns over completed sessions only', () => {
    const context = setup();
    addSessionWithStatus(context, REF, [['WE_NOT_I', 'SECURITY_GAP']]);
    addSessionWithStatus(context, REF, [['WE_NOT_I', 'SECURITY_GAP']], 'abandoned');
    addSessionWithStatus(context, REF, [['WE_NOT_I']]);
    const { markdown } = call(context, { session_id: 3, language: 'en' });
    const patterns = markdown.slice(markdown.indexOf('## Recurring patterns'));
    expect(patterns).toBe(
      '## Recurring patterns\n\n- **Personal contribution unclear ("we", not "I")**: in 2 of the last 2 completed interviews\n',
    );
  });

  it.each(['active', 'abandoned'] as const)('returns INVALID_STATE for an %s session and writes nothing', (status) => {
    const context = setup();
    addSessionWithStatus(context, REF, [[]], status);
    expect(errorOf(exportReportTool.call({ candidate_ref: REF, session_id: 1 }, context)).code).toBe('INVALID_STATE');
    expect(existsSync(reportsDir)).toBe(false);
  });

  it('returns NOT_FOUND for an unknown session', () => {
    expect(errorOf(exportReportTool.call({ candidate_ref: REF, session_id: 999 }, setup())).code).toBe('NOT_FOUND');
  });

  it.each(['completed', 'active'] as const)(
    "returns the same NOT_FOUND for another candidate's %s session as for an unknown one, and writes nothing",
    (status) => {
      const context = setup();
      addSessionWithStatus(context, 'telegram:2', [['WE_NOT_I']], status);
      const unknownCandidate = errorOf(exportReportTool.call({ candidate_ref: REF, session_id: 1 }, context));
      context.repos.candidates.upsert({ externalRef: REF });
      const foreign = errorOf(exportReportTool.call({ candidate_ref: REF, session_id: 1 }, context));
      const unknown = errorOf(exportReportTool.call({ candidate_ref: REF, session_id: 999 }, context));
      expect(foreign.code).toBe('NOT_FOUND');
      expect(foreign).toEqual({ ...unknown, message: unknown.message.replace('999', '1') });
      expect(unknownCandidate).toEqual(foreign);
      expect(existsSync(reportsDir)).toBe(false);
    },
  );

  it('returns VALIDATION without candidate_ref', () => {
    const error = errorOf(exportReportTool.call({ session_id: 1 }, setup()));
    expect(error.code).toBe('VALIDATION');
    expect(error.message).toContain('candidate_ref:');
  });

  it('returns VALIDATION for an unknown language', () => {
    const error = errorOf(exportReportTool.call({ candidate_ref: REF, session_id: 1, language: 'de' }, setup()));
    expect(error.code).toBe('VALIDATION');
    expect(error.message).toContain('language:');
  });
});
