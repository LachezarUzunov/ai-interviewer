import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import type { Repositories } from '../src/repository/index.js';
import { startSessionTool } from '../src/tools/start-session.js';
import { addSessionWithStatus, connect, errorOf, POSTING_TEXT, setup, textJson } from './helpers.js';

const REF = 'telegram:1';
const validInput = { candidate_ref: REF, language: 'bg', feedback_language: 'en', mode: 'mixed' };

function addPosting(repos: Repositories, externalRef: string): number {
  const candidate = repos.candidates.upsert({ externalRef });
  return repos.jobPostings.insert({
    candidateId: candidate.id,
    title: 'Frontend Developer',
    rawText: POSTING_TEXT,
    requirements: ['React'],
    stack: [],
  }).id;
}

function finish(db: Db, sessionId: number, status: 'completed' | 'abandoned'): void {
  db.prepare('UPDATE sessions SET status = ? WHERE id = ?').run(status, sessionId);
}

function sessionCount(db: Db): number | undefined {
  return db.prepare<[], { n: number }>('SELECT COUNT(*) AS n FROM sessions').get()?.n;
}

describe('start_session handler', () => {
  it('creates the candidate and an active session', () => {
    const { repos } = setup();
    const result = startSessionTool.call(validInput, { repos });

    expect(result.structuredContent).toEqual({ session_id: 1, previous_sessions: 0, top_weaknesses: [] });
    expect(textJson(result)).toEqual(result.structuredContent);
    expect(repos.sessions.findById(1)).toMatchObject({
      candidate_id: repos.candidates.findByRef(REF)?.id,
      job_posting_id: null,
      language: 'bg',
      feedback_language: 'en',
      mode: 'mixed',
      status: 'active',
      ended_at: null,
    });
  });

  it('reuses an existing candidate and keeps their name', () => {
    const { repos } = setup();
    const candidate = repos.candidates.upsert({ externalRef: REF, displayName: 'Ivan' });
    startSessionTool.call(validInput, { repos });
    expect(repos.sessions.findById(1)?.candidate_id).toBe(candidate.id);
    expect(repos.candidates.findByRef(REF)).toEqual(candidate);
  });

  it("links the candidate's own job posting", () => {
    const { repos } = setup();
    const postingId = addPosting(repos, REF);
    const result = startSessionTool.call({ ...validInput, job_posting_id: postingId }, { repos });
    expect(result.isError).toBeUndefined();
    expect(repos.sessions.findById(1)?.job_posting_id).toBe(postingId);
  });

  it('returns NOT_FOUND for an unknown job posting and rolls back the candidate', () => {
    const { db, repos } = setup();
    const error = errorOf(startSessionTool.call({ ...validInput, job_posting_id: 999 }, { repos }));
    expect(error.code).toBe('NOT_FOUND');
    expect(sessionCount(db)).toBe(0);
    expect(repos.candidates.findByRef(REF)).toBeUndefined();
  });

  it("returns NOT_FOUND for another candidate's job posting", () => {
    const { db, repos } = setup();
    const postingId = addPosting(repos, 'telegram:2');
    const error = errorOf(startSessionTool.call({ ...validInput, job_posting_id: postingId }, { repos }));
    expect(error.code).toBe('NOT_FOUND');
    expect(sessionCount(db)).toBe(0);
  });

  it.each([{}, { abandon_active: false }])('returns INVALID_STATE when a session is active (%o)', (patch) => {
    const { db, repos } = setup();
    startSessionTool.call(validInput, { repos });
    const error = errorOf(startSessionTool.call({ ...validInput, ...patch }, { repos }));
    expect(error).toMatchObject({
      code: 'INVALID_STATE',
      hint: 'Call end_session or pass abandon_active: true',
    });
    expect(sessionCount(db)).toBe(1);
    expect(repos.sessions.findById(1)).toMatchObject({ status: 'active', ended_at: null });
  });

  it('lets different candidates have active sessions at the same time', () => {
    const { repos } = setup();
    startSessionTool.call(validInput, { repos });
    const other = startSessionTool.call({ ...validInput, candidate_ref: 'telegram:2' }, { repos });
    expect(other.structuredContent).toEqual({ session_id: 2, previous_sessions: 0, top_weaknesses: [] });
  });

  it('abandons only the active session of this candidate with abandon_active: true', () => {
    const { db, repos } = setup();
    startSessionTool.call(validInput, { repos });
    finish(db, 1, 'completed');
    startSessionTool.call(validInput, { repos });
    startSessionTool.call({ ...validInput, candidate_ref: 'telegram:2' }, { repos });

    const result = startSessionTool.call({ ...validInput, abandon_active: true }, { repos });

    expect(result.structuredContent).toEqual({ session_id: 4, previous_sessions: 1, top_weaknesses: [] });
    expect(repos.sessions.findById(1)?.status).toBe('completed');
    const abandoned = repos.sessions.findById(2);
    expect(abandoned?.status).toBe('abandoned');
    expect(abandoned?.ended_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(repos.sessions.findById(3)?.status).toBe('active');
    expect(repos.sessions.findById(4)?.status).toBe('active');
  });

  it('accepts abandon_active: true when nothing is active', () => {
    const { repos } = setup();
    const result = startSessionTool.call({ ...validInput, abandon_active: true }, { repos });
    expect(result.structuredContent).toEqual({ session_id: 1, previous_sessions: 0, top_weaknesses: [] });
  });

  it('rolls the abandon back when the new session cannot be inserted', () => {
    const { db, repos } = setup();
    startSessionTool.call(validInput, { repos });
    db.exec(`CREATE TRIGGER fail_insert BEFORE INSERT ON sessions BEGIN SELECT RAISE(ABORT, 'boom'); END`);
    expect(() => startSessionTool.call({ ...validInput, abandon_active: true }, { repos })).toThrow('boom');
    expect(repos.sessions.findById(1)).toMatchObject({ status: 'active', ended_at: null });
  });

  it("counts only the candidate's completed sessions in previous_sessions", () => {
    const { db, repos } = setup();
    for (const [index, status] of (['completed', 'abandoned', 'completed'] as const).entries()) {
      startSessionTool.call(validInput, { repos });
      finish(db, index + 1, status);
    }
    startSessionTool.call({ ...validInput, candidate_ref: 'telegram:2' }, { repos });
    finish(db, 4, 'completed');

    const result = startSessionTool.call(validInput, { repos });
    expect(result.structuredContent).toEqual({ session_id: 5, previous_sessions: 2, top_weaknesses: [] });
  });

  it('returns no top_weaknesses for a candidate without completed sessions', () => {
    const context = setup();
    addSessionWithStatus(context, REF, [['WE_NOT_I']], 'abandoned');
    const result = startSessionTool.call(validInput, context);
    expect(result.structuredContent).toMatchObject({ previous_sessions: 0, top_weaknesses: [] });
  });

  it('puts a code shared by two completed sessions first, with 2 of 2', () => {
    const context = setup();
    addSessionWithStatus(context, REF, [['WE_NOT_I', 'NO_TRADEOFFS']]);
    addSessionWithStatus(context, REF, [['WE_NOT_I'], ['SECURITY_GAP']]);
    const result = startSessionTool.call(validInput, context);
    // NO_TRADEOFFS and SECURITY_GAP tie at 1 session, so the code decides; only 2 items are returned.
    expect(result.structuredContent).toEqual({
      session_id: 3,
      previous_sessions: 2,
      top_weaknesses: [
        { code: 'WE_NOT_I', label: 'Personal contribution unclear ("we", not "I")', sessions_with_issue: 2, completed_sessions: 2 },
        { code: 'NO_TRADEOFFS', label: 'No trade-offs or alternatives', sessions_with_issue: 1, completed_sessions: 2 },
      ],
    });
  });

  it('labels top_weaknesses in the feedback_language', () => {
    const context = setup();
    addSessionWithStatus(context, REF, [['WE_NOT_I']]);
    const result = startSessionTool.call({ ...validInput, feedback_language: 'bg' }, context);
    expect(result.structuredContent).toMatchObject({
      top_weaknesses: [{ code: 'WE_NOT_I', label: 'Личният принос не е ясен („ние“ вместо „аз“)' }],
    });
  });

  it("ignores abandoned sessions, the abandoned one included, and other candidates' sessions", () => {
    const context = setup();
    addSessionWithStatus(context, REF, [['NO_TRADEOFFS']]);
    addSessionWithStatus(context, REF, [['WE_NOT_I']], 'abandoned');
    addSessionWithStatus(context, 'telegram:2', [['WE_NOT_I']]);
    addSessionWithStatus(context, REF, [['WE_NOT_I']], 'active');
    const result = startSessionTool.call({ ...validInput, abandon_active: true }, context);
    expect(context.repos.sessions.findById(4)?.status).toBe('abandoned');
    expect(result.structuredContent).toEqual({
      session_id: 5,
      previous_sessions: 1,
      top_weaknesses: [
        { code: 'NO_TRADEOFFS', label: 'No trade-offs or alternatives', sessions_with_issue: 1, completed_sessions: 1 },
      ],
    });
  });

  it.each([
    ['an empty candidate_ref', { candidate_ref: ' ' }, 'candidate_ref'],
    ['an unknown language', { language: 'de' }, 'language'],
    ['a missing feedback_language', { feedback_language: undefined }, 'feedback_language'],
    ['an unknown mode', { mode: 'casual' }, 'mode'],
    ['a non-integer job_posting_id', { job_posting_id: 1.5 }, 'job_posting_id'],
  ])('returns VALIDATION with the field path for %s', (_label, patch, path) => {
    const { db, repos } = setup();
    const error = errorOf(startSessionTool.call({ ...validInput, ...patch }, { repos }));
    expect(error.code).toBe('VALIDATION');
    expect(error.message).toContain(`${path}:`);
    expect(sessionCount(db)).toBe(0);
  });
});

describe('start_session and save_turn over MCP', () => {
  it('runs a session and returns output the client validates against outputSchema', async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    const listing = tools.find((t) => t.name === 'start_session');
    expect(listing?.inputSchema.required).not.toContain('abandon_active');

    const started = (await client.callTool({ name: 'start_session', arguments: validInput })) as CallToolResult;
    expect(started.structuredContent).toEqual({ session_id: 1, previous_sessions: 0, top_weaknesses: [] });
    const saved = (await client.callTool({
      name: 'save_turn',
      arguments: {
        session_id: 1,
        phase: 'intro',
        question: 'Разкажете ми за себе си.',
        answer: 'Аз съм frontend разработчик.',
        language: 'bg',
        answer_source: 'voice',
      },
    })) as CallToolResult;
    expect(saved.structuredContent).toEqual({ turn_id: 1, seq: 1, turns_in_session: 1 });
  });
});
