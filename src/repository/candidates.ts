import type { Db } from '../db/client.js';
import { NOW_ISO } from './sql.js';

export interface Candidate {
  id: number;
  external_ref: string;
  display_name: string | null;
  created_at: string;
}

export interface UpsertCandidate {
  externalRef: string;
  /** Updates the stored name when given; keeps the existing one when omitted. */
  displayName?: string | undefined;
}

export interface CandidateRepository {
  upsert(input: UpsertCandidate): Candidate;
  findByRef(externalRef: string): Candidate | undefined;
}

export function createCandidateRepository(db: Db): CandidateRepository {
  const upsertStmt = db.prepare<[string, string | null], Candidate>(`
    INSERT INTO candidates (external_ref, display_name, created_at)
    VALUES (?, ?, ${NOW_ISO})
    ON CONFLICT (external_ref) DO UPDATE
      SET display_name = COALESCE(excluded.display_name, candidates.display_name)
    RETURNING id, external_ref, display_name, created_at
  `);
  const findByRefStmt = db.prepare<[string], Candidate>(
    'SELECT id, external_ref, display_name, created_at FROM candidates WHERE external_ref = ?',
  );

  return {
    upsert({ externalRef, displayName }) {
      const row = upsertStmt.get(externalRef, displayName ?? null);
      if (!row) throw new Error('Candidate upsert returned no row');
      return row;
    },
    findByRef(externalRef) {
      return findByRefStmt.get(externalRef);
    },
  };
}
