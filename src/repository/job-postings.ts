import type { Db } from '../db/client.js';
import type { Seniority } from '../domain/schemas.js';
import { NOW_ISO, parseStringArray } from './sql.js';

export interface NewJobPosting {
  candidateId: number;
  title: string;
  company?: string | undefined;
  seniority?: Seniority | undefined;
  rawText: string;
  requirements: string[];
  stack: string[];
}

export interface JobPosting {
  id: number;
  candidate_id: number;
  title: string;
  company: string | null;
  seniority: Seniority | null;
  raw_text: string;
  requirements: string[];
  stack: string[];
  created_at: string;
}

interface JobPostingRow extends Omit<JobPosting, 'requirements' | 'stack'> {
  requirements_json: string;
  stack_json: string;
}

export interface JobPostingRepository {
  insert(input: NewJobPosting): JobPosting;
  findById(id: number): JobPosting | undefined;
}

const COLUMNS =
  'id, candidate_id, title, company, seniority, raw_text, requirements_json, stack_json, created_at';

function toJobPosting({ requirements_json, stack_json, ...rest }: JobPostingRow): JobPosting {
  return { ...rest, requirements: parseStringArray(requirements_json), stack: parseStringArray(stack_json) };
}

export function createJobPostingRepository(db: Db): JobPostingRepository {
  const insertStmt = db.prepare<
    [number, string, string | null, Seniority | null, string, string, string],
    JobPostingRow
  >(`
    INSERT INTO job_postings
      (candidate_id, title, company, seniority, raw_text, requirements_json, stack_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ${NOW_ISO})
    RETURNING ${COLUMNS}
  `);
  const findByIdStmt = db.prepare<[number], JobPostingRow>(`SELECT ${COLUMNS} FROM job_postings WHERE id = ?`);

  return {
    insert(input) {
      const row = insertStmt.get(
        input.candidateId,
        input.title,
        input.company ?? null,
        input.seniority ?? null,
        input.rawText,
        JSON.stringify(input.requirements),
        JSON.stringify(input.stack),
      );
      if (!row) throw new Error('Job posting insert returned no row');
      return toJobPosting(row);
    },
    findById(id) {
      const row = findByIdStmt.get(id);
      return row ? toJobPosting(row) : undefined;
    },
  };
}
