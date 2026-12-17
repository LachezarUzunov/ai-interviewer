import { describe, expect, it } from 'vitest';
import { endSessionTool } from '../src/tools/end-session.js';
import { saveTurnTool } from '../src/tools/save-turn.js';
import { startSessionTool } from '../src/tools/start-session.js';
import { addEvaluation, addTurn, errorOf, setupSessions, textJson } from './helpers.js';

const validInput = { session_id: 1, summary: 'Силен технически, но не обяснява решенията си.' };
const startInput = { candidate_ref: 'telegram:1', language: 'bg', feedback_language: 'bg', mode: 'mixed' };

describe('end_session handler', () => {
  it('completes the session and stores ended_at and the summary', () => {
    const { repos } = setupSessions();
    const turnId = addTurn(repos, 1);
    addTurn(repos, 1);
    addEvaluation(repos, turnId);

    const result = endSessionTool.call(validInput, { repos });

    expect(result.structuredContent).toEqual({ session_id: 1, status: 'completed', turns: 2, evaluated_turns: 1 });
    expect(textJson(result)).toEqual(result.structuredContent);
    const session = repos.sessions.findById(1);
    expect(session).toMatchObject({ status: 'completed', summary: validInput.summary });
    expect(session?.ended_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(repos.sessions.findById(2)).toMatchObject({ status: 'active', summary: null, ended_at: null });
  });

  it('returns NOT_FOUND for an unknown session', () => {
    const error = errorOf(endSessionTool.call({ ...validInput, session_id: 999 }, setupSessions()));
    expect(error.code).toBe('NOT_FOUND');
  });

  it('returns INVALID_STATE on a second call and keeps the first summary', () => {
    const { repos } = setupSessions();
    addEvaluation(repos, addTurn(repos, 1));
    endSessionTool.call(validInput, { repos });
    const before = repos.sessions.findById(1);
    const error = errorOf(endSessionTool.call({ ...validInput, summary: 'Друго.' }, { repos }));
    expect(error.code).toBe('INVALID_STATE');
    expect(error.message).toContain('completed');
    expect(repos.sessions.findById(1)).toEqual(before);
  });

  it('returns INVALID_STATE for an abandoned session', () => {
    const { repos } = setupSessions();
    addTurn(repos, 1);
    startSessionTool.call({ ...startInput, abandon_active: true }, { repos });
    expect(errorOf(endSessionTool.call(validInput, { repos })).code).toBe('INVALID_STATE');
    expect(repos.sessions.findById(1)).toMatchObject({ status: 'abandoned', summary: null });
  });

  it('returns INVALID_STATE for a session without turns and leaves it active', () => {
    const { repos } = setupSessions();
    const error = errorOf(endSessionTool.call(validInput, { repos }));
    expect(error.code).toBe('INVALID_STATE');
    expect(error.message).toContain('no turns');
    expect(repos.sessions.findById(1)).toMatchObject({ status: 'active', ended_at: null });
  });

  it('returns INVALID_STATE for a session without an evaluation and leaves it active', () => {
    const { repos } = setupSessions();
    const turnId = addTurn(repos, 1);
    const error = errorOf(endSessionTool.call(validInput, { repos }));
    expect(error).toMatchObject({ code: 'INVALID_STATE', hint: 'Call save_evaluation first' });
    expect(repos.sessions.findById(1)).toMatchObject({ status: 'active', summary: null, ended_at: null });

    addEvaluation(repos, turnId);
    expect(endSessionTool.call(validInput, { repos }).isError).toBeUndefined();
  });

  it('frees the candidate for a new session and counts only completed ones', () => {
    const { repos } = setupSessions();
    addEvaluation(repos, addTurn(repos, 1));
    endSessionTool.call(validInput, { repos });
    expect(startSessionTool.call(startInput, { repos }).structuredContent).toEqual({
      session_id: 3,
      previous_sessions: 1, top_weaknesses: [],
    });
    // Session 3 is abandoned, so it does not count.
    expect(startSessionTool.call({ ...startInput, abandon_active: true }, { repos }).structuredContent).toEqual({
      session_id: 4,
      previous_sessions: 1, top_weaknesses: [],
    });
  });

  it('stops save_turn from adding to a completed session', () => {
    const { repos } = setupSessions();
    addEvaluation(repos, addTurn(repos, 1));
    endSessionTool.call(validInput, { repos });
    const turn = { session_id: 1, phase: 'intro', question: 'q', answer: 'a', language: 'bg', answer_source: 'text' };
    expect(errorOf(saveTurnTool.call(turn, { repos })).code).toBe('INVALID_STATE');
  });

  it.each([
    ['a missing session_id', { session_id: undefined }, 'session_id'],
    ['an empty summary', { summary: '  ' }, 'summary'],
  ])('returns VALIDATION with the field path for %s', (_label, patch, path) => {
    const { repos } = setupSessions();
    addEvaluation(repos, addTurn(repos, 1));
    const error = errorOf(endSessionTool.call({ ...validInput, ...patch }, { repos }));
    expect(error.code).toBe('VALIDATION');
    expect(error.message).toContain(`${path}:`);
    expect(repos.sessions.findById(1)?.status).toBe('active');
  });
});
