import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { ISSUE_CODES } from '../src/domain/issue-codes.js';
import type { Repositories } from '../src/repository/index.js';
import { saveEvaluationTool } from '../src/tools/save-evaluation.js';
import { addTurn, connect, errorOf, setupSessions, textJson } from './helpers.js';

const issue = { code: 'NO_DECISION_RATIONALE', detail: 'Не казва защо Redis, а не Memcached.' };

function evaluation(turn_id: number, patch: Record<string, unknown> = {}): Record<string, unknown> {
  return { turn_id, issues: [issue], strengths: [], stronger_answer: 'Избрах Redis, защото…', ...patch };
}

/** Session 1 has turns 1, 2, 3; session 2 (another candidate) has turn 4. */
function setupTurns(): { db: Db; repos: Repositories } {
  const context = setupSessions();
  for (const sessionId of [1, 1, 1, 2]) addTurn(context.repos, sessionId);
  return context;
}

function rowCounts(db: Db): { evaluations: number; issues: number } | undefined {
  return db
    .prepare<[], { evaluations: number; issues: number }>(
      'SELECT (SELECT COUNT(*) FROM evaluations) AS evaluations, (SELECT COUNT(*) FROM evaluation_issues) AS issues',
    )
    .get();
}

const EMPTY = { evaluations: 0, issues: 0 };

describe('save_evaluation handler', () => {
  it('stores the whole batch and returns it as structuredContent and identical text JSON', () => {
    const { repos } = setupTurns();
    const full = evaluation(1, {
      issues: [{ ...issue, evidence: 'ползвахме Redis' }, { code: 'WE_NOT_I', detail: 'Личният принос не е ясен.' }],
      strengths: ['Назовава конкретна технология'],
      filler_words: { ъъъ: 3, нали: 2 },
    });
    const result = saveEvaluationTool.call(
      { session_id: 1, evaluations: [full, evaluation(2, { issues: [] }), evaluation(3)] },
      { repos },
    );

    expect(result.structuredContent).toEqual({ saved: 3, unevaluated_turn_ids: [] });
    expect(textJson(result)).toEqual(result.structuredContent);
    expect(repos.evaluations.findByTurnId(1)).toMatchObject({
      strengths: ['Назовава конкретна технология'],
      stronger_answer: 'Избрах Redis, защото…',
      filler_words: { ъъъ: 3, нали: 2 },
      issues: [
        { ...issue, evidence: 'ползвахме Redis' },
        { code: 'WE_NOT_I', detail: 'Личният принос не е ясен.', evidence: null },
      ],
    });
    expect(repos.evaluations.findByTurnId(2)).toMatchObject({ issues: [], strengths: [], filler_words: {} });
  });

  it('lists the turns of this session that were left out', () => {
    const { repos } = setupTurns();
    const result = saveEvaluationTool.call({ session_id: 1, evaluations: [evaluation(2)] }, { repos });
    expect(result.structuredContent).toEqual({ saved: 1, unevaluated_turn_ids: [1, 3] });
  });

  it.each(ISSUE_CODES)('accepts the seeded code %s', (code) => {
    const { repos } = setupTurns();
    const result = saveEvaluationTool.call(
      { session_id: 1, evaluations: [evaluation(1, { issues: [{ ...issue, code }] })] },
      { repos },
    );
    expect(result.isError).toBeUndefined();
  });

  it('returns NOT_FOUND for an unknown session', () => {
    const error = errorOf(saveEvaluationTool.call({ session_id: 999, evaluations: [evaluation(1)] }, setupTurns()));
    expect(error.code).toBe('NOT_FOUND');
  });

  it.each(['completed', 'abandoned'])('returns INVALID_STATE for a session that is %s', (status) => {
    const { db, repos } = setupTurns();
    db.prepare('UPDATE sessions SET status = ? WHERE id = 1').run(status);
    const error = errorOf(saveEvaluationTool.call({ session_id: 1, evaluations: [evaluation(1)] }, { repos }));
    expect(error.code).toBe('INVALID_STATE');
    expect(rowCounts(db)).toEqual(EMPTY);
  });

  it.each([
    ['of another session', 4],
    ['that does not exist', 999],
  ])('rolls back the batch with VALIDATION for a turn %s', (_label, turnId) => {
    const { db, repos } = setupTurns();
    const error = errorOf(
      saveEvaluationTool.call(
        { session_id: 1, evaluations: [evaluation(1), evaluation(turnId), evaluation(2)] },
        { repos },
      ),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.message).toContain('evaluations.1.turn_id:');
    expect(rowCounts(db)).toEqual(EMPTY);
  });

  it('saves nothing for an unknown code in the middle of a batch, lists the valid codes, and accepts a retry', () => {
    const { db, repos } = setupTurns();
    const bad = evaluation(2, { issues: [issue, { ...issue, code: 'BAD_VIBES' }] });
    const error = errorOf(
      saveEvaluationTool.call({ session_id: 1, evaluations: [evaluation(1), bad, evaluation(3)] }, { repos }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.message).toContain('evaluations.1.issues.1.code:');
    for (const code of ISSUE_CODES) expect(error.hint).toContain(code);
    expect(rowCounts(db)).toEqual(EMPTY);

    const retry = saveEvaluationTool.call(
      { session_id: 1, evaluations: [evaluation(1), evaluation(2), evaluation(3)] },
      { repos },
    );
    expect(retry.structuredContent).toEqual({ saved: 3, unevaluated_turn_ids: [] });
  });

  it('rolls back rows already written when the database rejects a code mid-batch', () => {
    const { db, repos } = setupTurns();
    // Passes the zod enum but breaks the foreign key, so the failure happens after turn 1 was inserted.
    db.exec("DELETE FROM issue_codes WHERE code = 'WE_NOT_I'");
    const bad = evaluation(2, { issues: [issue, { ...issue, code: 'WE_NOT_I' }] });
    expect(() =>
      saveEvaluationTool.call({ session_id: 1, evaluations: [evaluation(1), bad, evaluation(3)] }, { repos }),
    ).toThrow(/FOREIGN KEY/);
    expect(rowCounts(db)).toEqual(EMPTY);
  });

  it.each([
    ['the same turn', 1],
    ['a turn the first call left out', 2],
  ])('returns CONFLICT on a second call with %s and keeps the first batch', (_label, turnId) => {
    const { db, repos } = setupTurns();
    saveEvaluationTool.call({ session_id: 1, evaluations: [evaluation(1)] }, { repos });
    const error = errorOf(saveEvaluationTool.call({ session_id: 1, evaluations: [evaluation(turnId)] }, { repos }));
    expect(error.code).toBe('CONFLICT');
    expect(rowCounts(db)).toEqual({ evaluations: 1, issues: 1 });
  });

  it('does not let one evaluated session block another', () => {
    const { repos } = setupTurns();
    saveEvaluationTool.call({ session_id: 1, evaluations: [evaluation(1)] }, { repos });
    const result = saveEvaluationTool.call({ session_id: 2, evaluations: [evaluation(4)] }, { repos });
    expect(result.structuredContent).toEqual({ saved: 1, unevaluated_turn_ids: [] });
  });

  it.each([
    ['an empty batch', [], 'evaluations'],
    ['more than 30 evaluations', Array.from({ length: 31 }, (_, i) => evaluation(i + 1)), 'evaluations'],
    ['a duplicate turn', [evaluation(1), evaluation(1)], 'evaluations.1.turn_id'],
    ['more than 5 issues', [evaluation(1, { issues: Array.from({ length: 6 }, () => issue) })], 'evaluations.0.issues'],
    ['more than 3 strengths', [evaluation(1, { strengths: ['a', 'b', 'c', 'd'] })], 'evaluations.0.strengths'],
    ['an empty stronger_answer', [evaluation(1, { stronger_answer: ' ' })], 'evaluations.0.stronger_answer'],
    ['an empty detail', [evaluation(1, { issues: [{ ...issue, detail: '' }] })], 'evaluations.0.issues.0.detail'],
    ['a fractional filler count', [evaluation(1, { filler_words: { нали: 1.5 } })], 'evaluations.0.filler_words.нали'],
  ])('returns VALIDATION with the field path for %s', (_label, evaluations, path) => {
    const { db, repos } = setupTurns();
    const error = errorOf(saveEvaluationTool.call({ session_id: 1, evaluations }, { repos }));
    expect(error.code).toBe('VALIDATION');
    expect(error.message).toContain(`${path}:`);
    expect(rowCounts(db)).toEqual(EMPTY);
  });
});

describe('a full interview over MCP', () => {
  it('runs start_session, save_turn, save_evaluation, end_session and counts the session next time', async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    expect(JSON.stringify(tools.find((t) => t.name === 'save_evaluation')?.inputSchema)).toContain(
      `"enum":${JSON.stringify(ISSUE_CODES)}`,
    );
    const call = async (name: string, args: Record<string, unknown>): Promise<unknown> =>
      ((await client.callTool({ name, arguments: args })) as CallToolResult).structuredContent;
    const start = { candidate_ref: 'telegram:1', language: 'bg', feedback_language: 'bg', mode: 'mixed' };

    expect(await call('start_session', start)).toEqual({ session_id: 1, previous_sessions: 0, top_weaknesses: [] });
    await call('save_turn', {
      session_id: 1,
      phase: 'technical',
      question: 'Защо избра Redis?',
      answer: 'Беше бързо.',
      language: 'bg',
      answer_source: 'voice',
    });
    expect(await call('save_evaluation', { session_id: 1, evaluations: [evaluation(1)] })).toEqual({
      saved: 1,
      unevaluated_turn_ids: [],
    });
    expect(await call('end_session', { session_id: 1, summary: 'Добър старт.' })).toEqual({
      session_id: 1,
      status: 'completed',
      turns: 1,
      evaluated_turns: 1,
    });
    expect(await call('start_session', start)).toEqual({
      session_id: 2,
      previous_sessions: 1,
      top_weaknesses: [
        { code: 'NO_DECISION_RATIONALE', label: 'Не обяснява защо', sessions_with_issue: 1, completed_sessions: 1 },
      ],
    });
  });
});
