import type { Db } from '../db/client.js';
import { createCandidateRepository, type CandidateRepository } from './candidates.js';
import { createEvaluationRepository, type EvaluationRepository } from './evaluations.js';
import { createHistoryRepository, type HistoryRepository } from './history.js';
import { createJobPostingRepository, type JobPostingRepository } from './job-postings.js';
import { createSessionRepository, type SessionRepository } from './sessions.js';
import { createTurnRepository, type TurnRepository } from './turns.js';

export type { Candidate, UpsertCandidate } from './candidates.js';
export type { Evaluation, EvaluationIssue, NewEvaluation, NewEvaluationIssue } from './evaluations.js';
export type { CompletedSession, Weakness, WeaknessExample, WeaknessQuery, WeaknessSummary } from './history.js';
export type { JobPosting, NewJobPosting } from './job-postings.js';
export type { NewSession, Session, SessionStatus } from './sessions.js';
export type { NewTurn, Turn } from './turns.js';

export interface Repositories {
  candidates: CandidateRepository;
  jobPostings: JobPostingRepository;
  sessions: SessionRepository;
  turns: TurnRepository;
  evaluations: EvaluationRepository;
  history: HistoryRepository;
  /**
   * Runs fn in one SQLite write transaction; rolls back if it throws. It takes the write lock up front,
   * so a read-then-write fn stays correct when another server process uses the same file.
   */
  transaction<T>(fn: () => T): T;
}

export function createRepositories(db: Db): Repositories {
  return {
    candidates: createCandidateRepository(db),
    jobPostings: createJobPostingRepository(db),
    sessions: createSessionRepository(db),
    turns: createTurnRepository(db),
    evaluations: createEvaluationRepository(db),
    history: createHistoryRepository(db),
    transaction: (fn) => db.transaction(fn).immediate(),
  };
}
