import { describe, expect, it } from 'vitest';
import { getHistoryTool } from '../src/tools/get-history.js';
import { addSessionWithStatus, errorOf, POSTING_TEXT, setup, textJson } from './helpers.js';

const REF = 'telegram:1';

function sessionIds(result: ReturnType<typeof getHistoryTool.call>): number[] {
  return (result.structuredContent as { sessions: { session_id: number }[] }).sessions.map((s) => s.session_id);
}

describe('get_history handler', () => {
  it('lists completed sessions newest first, with job title, turns and top issue codes', () => {
    const context = setup();
    const { db, repos } = context;
    addSessionWithStatus(context, REF, [['WE_NOT_I', 'NO_TRADEOFFS'], ['WE_NOT_I']]);
    addSessionWithStatus(context, REF, [[]]);
    const posting = repos.jobPostings.insert({
      candidateId: 1,
      title: 'Frontend Developer',
      rawText: POSTING_TEXT,
      requirements: ['React'],
      stack: [],
    });
    db.prepare('UPDATE sessions SET job_posting_id = ? WHERE id = 1').run(posting.id);

    const result = getHistoryTool.call({ candidate_ref: REF }, { repos });
    const common = { language: 'bg', mode: 'mixed', status: 'completed' };
    expect(result.structuredContent).toEqual({
      sessions: [
        { ...common, session_id: 2, started_at: '2026-01-02T00:00:00.000Z', job_title: null, turns: 1, top_issue_codes: [] },
        {
          ...common,
          session_id: 1,
          started_at: '2026-01-01T00:00:00.000Z',
          job_title: 'Frontend Developer',
          turns: 2,
          top_issue_codes: ['WE_NOT_I', 'NO_TRADEOFFS'],
        },
      ],
    });
    expect(textJson(result)).toEqual(result.structuredContent);
  });

  it('returns at most 3 codes, by count and then by code', () => {
    const context = setup();
    addSessionWithStatus(context, REF, [
      ['WE_NOT_I', 'SECURITY_GAP', 'NO_TRADEOFFS', 'NO_CONCRETE_EXAMPLE'],
      ['WE_NOT_I'],
    ]);
    expect(getHistoryTool.call({ candidate_ref: REF }, context).structuredContent).toMatchObject({
      sessions: [{ top_issue_codes: ['WE_NOT_I', 'NO_CONCRETE_EXAMPLE', 'NO_TRADEOFFS'] }],
    });
  });

  it("excludes abandoned and active sessions and other candidates' sessions", () => {
    const context = setup();
    addSessionWithStatus(context, REF, [[]]);
    addSessionWithStatus(context, REF, [['WE_NOT_I']], 'abandoned');
    addSessionWithStatus(context, 'telegram:2', [[]]);
    addSessionWithStatus(context, REF, [['WE_NOT_I']], 'active');
    expect(sessionIds(getHistoryTool.call({ candidate_ref: REF }, context))).toEqual([1]);
  });

  it('returns 5 sessions by default and respects limit', () => {
    const context = setup();
    for (let i = 0; i < 7; i++) addSessionWithStatus(context, REF, [[]]);
    expect(sessionIds(getHistoryTool.call({ candidate_ref: REF }, context))).toEqual([7, 6, 5, 4, 3]);
    expect(sessionIds(getHistoryTool.call({ candidate_ref: REF, limit: 2 }, context))).toEqual([7, 6]);
  });

  it('returns an empty list for a known candidate without completed sessions', () => {
    const context = setup();
    context.repos.candidates.upsert({ externalRef: REF });
    expect(getHistoryTool.call({ candidate_ref: REF }, context).structuredContent).toEqual({ sessions: [] });
  });

  it('returns NOT_FOUND for an unknown candidate and does not create it', () => {
    const { repos } = setup();
    expect(errorOf(getHistoryTool.call({ candidate_ref: REF }, { repos })).code).toBe('NOT_FOUND');
    expect(repos.candidates.findByRef(REF)).toBeUndefined();
  });

  it.each([0, 21, 1.5])('returns VALIDATION for limit %s', (limit) => {
    const error = errorOf(getHistoryTool.call({ candidate_ref: REF, limit }, setup()));
    expect(error.code).toBe('VALIDATION');
    expect(error.message).toContain('limit:');
  });
});
