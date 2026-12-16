import type { Db } from '../db/client.js';
import type { InterviewMode, Language } from '../domain/schemas.js';
import { NOW_ISO } from './sql.js';

export type SessionStatus = 'active' | 'completed' | 'abandoned';

export interface NewSession {
  candidateId: number;
  jobPostingId?: number | undefined;
  language: Language;
  feedbackLanguage: Language;
  mode: InterviewMode;
}

export interface Session {
  id: number;
  candidate_id: number;
  job_posting_id: number | null;
  language: Language;
  feedback_language: Language;
  mode: InterviewMode;
  status: SessionStatus;
  summary: string | null;
  started_at: string;
  ended_at: string | null;
}

export interface SessionRepository {
  /** Returns undefined when the candidate already has an active session (ux_one_active_session). */
  insertActive(input: NewSession): Session | undefined;
  findById(id: number): Session | undefined;
  /** Marks the candidate's active session, if any, as abandoned. */
  abandonActive(candidateId: number): void;
  /** Marks an active session as completed. The caller checks that it is active. */
  complete(id: number, summary: string): void;
  countCompleted(candidateId: number): number;
}

const COLUMNS =
  'id, candidate_id, job_posting_id, language, feedback_language, mode, status, summary, started_at, ended_at';

export function createSessionRepository(db: Db): SessionRepository {
  const insertStmt = db.prepare<[number, number | null, Language, Language, InterviewMode], Session>(`
    INSERT INTO sessions (candidate_id, job_posting_id, language, feedback_language, mode, status, started_at)
    VALUES (?, ?, ?, ?, ?, 'active', ${NOW_ISO})
    ON CONFLICT (candidate_id) WHERE status = 'active' DO NOTHING
    RETURNING ${COLUMNS}
  `);
  const findByIdStmt = db.prepare<[number], Session>(`SELECT ${COLUMNS} FROM sessions WHERE id = ?`);
  const abandonStmt = db.prepare<[number]>(`
    UPDATE sessions SET status = 'abandoned', ended_at = ${NOW_ISO}
    WHERE candidate_id = ? AND status = 'active'
  `);
  const completeStmt = db.prepare<[string, number]>(`
    UPDATE sessions SET status = 'completed', ended_at = ${NOW_ISO}, summary = ?
    WHERE id = ? AND status = 'active'
  `);
  const countCompletedStmt = db.prepare<[number], { n: number }>(
    "SELECT COUNT(*) AS n FROM sessions WHERE candidate_id = ? AND status = 'completed'",
  );

  return {
    insertActive(input) {
      return insertStmt.get(
        input.candidateId,
        input.jobPostingId ?? null,
        input.language,
        input.feedbackLanguage,
        input.mode,
      );
    },
    findById(id) {
      return findByIdStmt.get(id);
    },
    abandonActive(candidateId) {
      abandonStmt.run(candidateId);
    },
    complete(id, summary) {
      completeStmt.run(summary, id);
    },
    countCompleted(candidateId) {
      return countCompletedStmt.get(candidateId)?.n ?? 0;
    },
  };
}
