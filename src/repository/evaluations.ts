import { z } from 'zod';
import type { Db } from '../db/client.js';
import type { IssueCode } from '../domain/issue-codes.js';
import { NOW_ISO, parseStringArray } from './sql.js';

export interface NewEvaluationIssue {
  code: IssueCode;
  detail: string;
  evidence?: string | undefined;
}

export interface NewEvaluation {
  turnId: number;
  issues: NewEvaluationIssue[];
  strengths: string[];
  strongerAnswer: string;
  fillerWords?: Record<string, number> | undefined;
}

export interface EvaluationIssue {
  code: IssueCode;
  detail: string;
  evidence: string | null;
}

export interface Evaluation {
  id: number;
  turn_id: number;
  strengths: string[];
  stronger_answer: string;
  filler_words: Record<string, number>;
  created_at: string;
  issues: EvaluationIssue[];
}

interface EvaluationRow extends Omit<Evaluation, 'strengths' | 'filler_words' | 'issues'> {
  strengths_json: string;
  filler_words_json: string;
}

export interface EvaluationRepository {
  /** Inserts an evaluation and its issues. Several rows: call it inside a transaction. */
  insert(input: NewEvaluation): void;
  findByTurnId(turnId: number): Evaluation | undefined;
  /** Number of the session's turns that have an evaluation. */
  countBySession(sessionId: number): number;
  /** The session's turns without an evaluation, in seq order. */
  unevaluatedTurnIds(sessionId: number): number[];
}

const FillerWords = z.record(z.string(), z.number());

export function createEvaluationRepository(db: Db): EvaluationRepository {
  const insertStmt = db.prepare<[number, string, string, string], { id: number }>(`
    INSERT INTO evaluations (turn_id, strengths_json, stronger_answer, filler_words_json, created_at)
    VALUES (?, ?, ?, ?, ${NOW_ISO})
    RETURNING id
  `);
  const insertIssueStmt = db.prepare<[number, IssueCode, string, string | null]>(
    'INSERT INTO evaluation_issues (evaluation_id, code, detail, evidence) VALUES (?, ?, ?, ?)',
  );
  const findByTurnStmt = db.prepare<[number], EvaluationRow>(`
    SELECT id, turn_id, strengths_json, stronger_answer, filler_words_json, created_at
    FROM evaluations WHERE turn_id = ?
  `);
  const issuesStmt = db.prepare<[number], EvaluationIssue>(
    'SELECT code, detail, evidence FROM evaluation_issues WHERE evaluation_id = ? ORDER BY id',
  );
  const countStmt = db.prepare<[number], { n: number }>(`
    SELECT COUNT(*) AS n FROM evaluations e JOIN turns t ON t.id = e.turn_id WHERE t.session_id = ?
  `);
  const unevaluatedStmt = db.prepare<[number], { id: number }>(`
    SELECT t.id FROM turns t LEFT JOIN evaluations e ON e.turn_id = t.id
    WHERE t.session_id = ? AND e.id IS NULL
    ORDER BY t.seq
  `);

  return {
    insert(input) {
      const row = insertStmt.get(
        input.turnId,
        JSON.stringify(input.strengths),
        input.strongerAnswer,
        JSON.stringify(input.fillerWords ?? {}),
      );
      if (!row) throw new Error('Evaluation insert returned no row');
      for (const issue of input.issues) insertIssueStmt.run(row.id, issue.code, issue.detail, issue.evidence ?? null);
    },
    findByTurnId(turnId) {
      const row = findByTurnStmt.get(turnId);
      if (!row) return undefined;
      const { strengths_json, filler_words_json, ...rest } = row;
      return {
        ...rest,
        strengths: parseStringArray(strengths_json),
        filler_words: FillerWords.parse(JSON.parse(filler_words_json)),
        issues: issuesStmt.all(row.id),
      };
    },
    countBySession(sessionId) {
      return countStmt.get(sessionId)?.n ?? 0;
    },
    unevaluatedTurnIds(sessionId) {
      return unevaluatedStmt.all(sessionId).map((row) => row.id);
    },
  };
}
