import { ToolError } from '../domain/errors.js';
import type { Candidate, Repositories } from '../repository/index.js';

/** Returns the candidate, or throws NOT_FOUND. */
export function requireCandidate(repos: Repositories, candidateRef: string): Candidate {
  const candidate = repos.candidates.findByRef(candidateRef);
  if (!candidate) {
    throw new ToolError(
      'NOT_FOUND',
      `Candidate ${candidateRef} does not exist`,
      'Check candidate_ref; a new candidate has no history, so call start_session',
    );
  }
  return candidate;
}
