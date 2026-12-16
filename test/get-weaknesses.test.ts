import { describe, expect, it } from 'vitest';
import type { GetWeaknessesOutput } from '../src/domain/schemas.js';
import { getWeaknessesTool } from '../src/tools/get-weaknesses.js';
import { addSessionWithStatus, errorOf, setup, textJson } from './helpers.js';

const REF = 'telegram:1';

function call(context: ReturnType<typeof setup>, options: Record<string, unknown> = {}): GetWeaknessesOutput {
  const result = getWeaknessesTool.call({ candidate_ref: REF, ...options }, context);
  expect(result.isError).toBeUndefined();
  expect(textJson(result)).toEqual(result.structuredContent);
  return result.structuredContent as GetWeaknessesOutput;
}

describe('get_weaknesses handler', () => {
  it('counts sessions, not occurrences, against the completed total and returns the 2 most recent examples', () => {
    const context = setup();
    addSessionWithStatus(context, REF, [['WE_NOT_I']]); // turn 1
    addSessionWithStatus(context, REF, [[]]); // turn 2
    addSessionWithStatus(context, REF, [['WE_NOT_I'], ['WE_NOT_I']]); // turns 3 and 4

    expect(call(context)).toEqual({
      completed_sessions: 3,
      weaknesses: [
        {
          code: 'WE_NOT_I',
          label_bg: 'Личният принос не е ясен („ние“ вместо „аз“)',
          label_en: 'Personal contribution unclear ("we", not "I")',
          sessions_with_issue: 2,
          occurrences: 3,
          last_seen: '2026-01-03T00:00:00.000Z',
          examples: [
            { session_id: 3, question: 'Защо избра Redis?', detail: 'detail 4', evidence: 'evidence 4' },
            { session_id: 3, question: 'Защо избра Redis?', detail: 'detail 3', evidence: 'evidence 3' },
          ],
        },
      ],
    });
  });

  it('orders by number of sessions, then by code', () => {
    const context = setup();
    addSessionWithStatus(context, REF, [['WE_NOT_I', 'SECURITY_GAP', 'NO_TRADEOFFS']]);
    // SECURITY_GAP occurs most often, but in fewer sessions than WE_NOT_I.
    addSessionWithStatus(context, REF, [['WE_NOT_I', 'SECURITY_GAP', 'NO_TRADEOFFS'], ['SECURITY_GAP'], ['SECURITY_GAP']]);
    addSessionWithStatus(context, REF, [['WE_NOT_I']]);
    expect(call(context).weaknesses.map((w) => [w.code, w.sessions_with_issue])).toEqual([
      ['WE_NOT_I', 3],
      ['NO_TRADEOFFS', 2],
      ['SECURITY_GAP', 2],
    ]);
  });

  it("excludes abandoned and active sessions and other candidates' sessions from counts, total and examples", () => {
    const context = setup();
    addSessionWithStatus(context, REF, [['WE_NOT_I']]);
    addSessionWithStatus(context, REF, [['WE_NOT_I', 'SECURITY_GAP']], 'abandoned');
    addSessionWithStatus(context, 'telegram:2', [['WE_NOT_I', 'SECURITY_GAP']]);
    addSessionWithStatus(context, REF, [['WE_NOT_I', 'SECURITY_GAP']], 'active');

    const { completed_sessions, weaknesses } = call(context, { min_sessions: 1 });
    expect(completed_sessions).toBe(1);
    expect(weaknesses).toHaveLength(1);
    expect(weaknesses[0]).toMatchObject({
      code: 'WE_NOT_I',
      sessions_with_issue: 1,
      occurrences: 1,
      last_seen: '2026-01-01T00:00:00.000Z',
      examples: [{ session_id: 1 }],
    });
  });

  it('hides issues seen in one session by default and shows them with min_sessions: 1', () => {
    const context = setup();
    addSessionWithStatus(context, REF, [['WE_NOT_I']]);
    expect(call(context)).toEqual({ completed_sessions: 1, weaknesses: [] });
    expect(call(context, { min_sessions: 1 }).weaknesses).toHaveLength(1);
  });

  it('limits both the total and the counts to last_n_sessions (default 10)', () => {
    const context = setup();
    addSessionWithStatus(context, REF, [['SECURITY_GAP']]);
    for (let i = 0; i < 10; i++) addSessionWithStatus(context, REF, [['WE_NOT_I']]);

    const byDefault = call(context, { min_sessions: 1 });
    expect(byDefault.completed_sessions).toBe(10);
    expect(byDefault.weaknesses.map((w) => [w.code, w.sessions_with_issue])).toEqual([['WE_NOT_I', 10]]);
    expect(call(context, { last_n_sessions: 3 })).toMatchObject({
      completed_sessions: 3,
      weaknesses: [{ sessions_with_issue: 3 }],
    });
    expect(call(context, { min_sessions: 1, last_n_sessions: 11 }).weaknesses).toHaveLength(2);
  });

  it('returns null evidence when none was stored', () => {
    const context = setup();
    addSessionWithStatus(context, REF, [['WE_NOT_I']]);
    context.db.exec('UPDATE evaluation_issues SET evidence = NULL');
    expect(call(context, { min_sessions: 1 }).weaknesses[0]?.examples).toEqual([
      { session_id: 1, question: 'Защо избра Redis?', detail: 'detail 1', evidence: null },
    ]);
  });

  it('returns NOT_FOUND for an unknown candidate', () => {
    expect(errorOf(getWeaknessesTool.call({ candidate_ref: REF }, setup())).code).toBe('NOT_FOUND');
  });

  it.each(['min_sessions', 'last_n_sessions'])('returns VALIDATION for %s: 0', (field) => {
    const error = errorOf(getWeaknessesTool.call({ candidate_ref: REF, [field]: 0 }, setup()));
    expect(error.code).toBe('VALIDATION');
    expect(error.message).toContain(`${field}:`);
  });
});
