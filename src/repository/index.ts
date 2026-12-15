import type { Db } from '../db/client.js';
import { createCandidateRepository, type CandidateRepository } from './candidates.js';
import { createJobPostingRepository, type JobPostingRepository } from './job-postings.js';

export type { Candidate, UpsertCandidate } from './candidates.js';
export type { JobPosting, NewJobPosting } from './job-postings.js';

export interface Repositories {
  candidates: CandidateRepository;
  jobPostings: JobPostingRepository;
  /** Runs fn in one SQLite transaction; rolls back if it throws. */
  transaction<T>(fn: () => T): T;
}

export function createRepositories(db: Db): Repositories {
  return {
    candidates: createCandidateRepository(db),
    jobPostings: createJobPostingRepository(db),
    transaction: (fn) => db.transaction(fn)(),
  };
}
