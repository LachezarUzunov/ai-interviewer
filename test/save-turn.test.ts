import { describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import type { Repositories } from '../src/repository/index.js';
import { saveTurnTool } from '../src/tools/save-turn.js';
import { errorOf, setup, textJson } from './helpers.js';

const validInput = {
  session_id: 1,
  phase: 'technical',
  question: 'Защо избра Redis?',
  answer: 'Ъъъ, ние ползвахме Redis за кеширане.',
  language: 'bg',
  answer_source: 'voice',
};

function addSession(repos: Repositories, externalRef: string): number {
  const candidate = repos.candidates.upsert({ externalRef });
  const session = repos.sessions.insertActive({
    candidateId: candidate.id,
    language: 'bg',
    feedbackLanguage: 'bg',
    mode: 'mixed',
  });
  if (!session) throw new Error('candidate already has an active session');
  return session.id;
}

/** Two active sessions, ids 1 and 2, of different candidates. */
function setupSessions(): { db: Db; repos: Repositories } {
  const context = setup();
  addSession(context.repos, 'telegram:1');
  addSession(context.repos, 'telegram:2');
  return context;
}

describe('save_turn handler', () => {
  it('stores the question and answer verbatim', () => {
    const { repos } = setupSessions();
    const result = saveTurnTool.call(validInput, { repos });
    expect(result.structuredContent).toEqual({ turn_id: 1, seq: 1, turns_in_session: 1 });
    expect(textJson(result)).toEqual(result.structuredContent);
    expect(repos.turns.findById(1)).toMatchObject({ ...validInput, seq: 1, follow_up_of: null });
  });

  it('numbers turns 1, 2, 3 per session, also when sessions interleave', () => {
    const { db, repos } = setupSessions();
    const outputs = [1, 2, 1, 1, 2].map(
      (session_id) => saveTurnTool.call({ ...validInput, session_id }, { repos }).structuredContent,
    );
    expect(outputs).toEqual([
      { turn_id: 1, seq: 1, turns_in_session: 1 },
      { turn_id: 2, seq: 1, turns_in_session: 1 },
      { turn_id: 3, seq: 2, turns_in_session: 2 },
      { turn_id: 4, seq: 3, turns_in_session: 3 },
      { turn_id: 5, seq: 2, turns_in_session: 2 },
    ]);
    const ordered = db
      .prepare<[], { id: number }>('SELECT id FROM turns WHERE session_id = 1 ORDER BY seq')
      .all()
      .map((row) => row.id);
    expect(ordered).toEqual([1, 3, 4]);
  });

  it('uses MAX(seq) + 1, not the number of turns', () => {
    const { db, repos } = setupSessions();
    for (let i = 0; i < 3; i++) saveTurnTool.call(validInput, { repos });
    db.exec('DELETE FROM turns WHERE seq = 2');
    expect(saveTurnTool.call(validInput, { repos }).structuredContent).toMatchObject({ seq: 4, turns_in_session: 3 });
  });

  it('does not use up a seq on a rejected call', () => {
    const { repos } = setupSessions();
    saveTurnTool.call(validInput, { repos });
    errorOf(saveTurnTool.call({ ...validInput, follow_up_of: 999 }, { repos }));
    expect(saveTurnTool.call(validInput, { repos }).structuredContent).toMatchObject({ seq: 2 });
  });

  it('links a follow-up to a turn of the same session', () => {
    const { repos } = setupSessions();
    saveTurnTool.call(validInput, { repos });
    const result = saveTurnTool.call({ ...validInput, follow_up_of: 1 }, { repos });
    expect(result.structuredContent).toEqual({ turn_id: 2, seq: 2, turns_in_session: 2 });
    expect(repos.turns.findById(2)?.follow_up_of).toBe(1);
  });

  it.each([
    ['a turn of another session', 1],
    ['an unknown turn', 999],
  ])('returns VALIDATION when follow_up_of is %s', (_label, follow_up_of) => {
    const { repos } = setupSessions();
    saveTurnTool.call(validInput, { repos });
    const error = errorOf(saveTurnTool.call({ ...validInput, session_id: 2, follow_up_of }, { repos }));
    expect(error.code).toBe('VALIDATION');
    expect(error.message).toContain('follow_up_of:');
    expect(repos.turns.countBySession(2)).toBe(0);
  });

  it('returns NOT_FOUND for an unknown session', () => {
    const { repos } = setupSessions();
    const error = errorOf(saveTurnTool.call({ ...validInput, session_id: 999 }, { repos }));
    expect(error).toMatchObject({ code: 'NOT_FOUND', hint: 'Call start_session first' });
  });

  it.each(['completed', 'abandoned'])('returns INVALID_STATE for a session that is %s', (status) => {
    const { db, repos } = setupSessions();
    db.prepare('UPDATE sessions SET status = ? WHERE id = 1').run(status);
    const error = errorOf(saveTurnTool.call(validInput, { repos }));
    expect(error.code).toBe('INVALID_STATE');
    expect(error.message).toContain(status);
    expect(repos.turns.countBySession(1)).toBe(0);
  });

  it.each([
    ['a missing session_id', { session_id: undefined }, 'session_id'],
    ['an unknown phase', { phase: 'outro' }, 'phase'],
    ['an empty question', { question: '' }, 'question'],
    ['an empty answer', { answer: '  ' }, 'answer'],
    ['an unknown language', { language: 'de' }, 'language'],
    ['an unknown answer_source', { answer_source: 'video' }, 'answer_source'],
  ])('returns VALIDATION with the field path for %s', (_label, patch, path) => {
    const { repos } = setupSessions();
    const error = errorOf(saveTurnTool.call({ ...validInput, ...patch }, { repos }));
    expect(error.code).toBe('VALIDATION');
    expect(error.message).toContain(`${path}:`);
    expect(repos.turns.countBySession(1)).toBe(0);
  });
});
