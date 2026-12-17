import type { Db } from '../db/client.js';
import type { IssueCode } from '../domain/issue-codes.js';
import type { InterviewMode, Language } from '../domain/schemas.js';

export interface CompletedSession {
  session_id: number;
  started_at: string;
  job_title: string | null;
  language: Language;
  mode: InterviewMode;
  status: 'completed';
  turns: number;
  top_issue_codes: IssueCode[];
}

export interface WeaknessExample {
  session_id: number;
  question: string;
  detail: string;
  evidence: string | null;
}

export interface Weakness {
  code: IssueCode;
  label_bg: string;
  label_en: string;
  sessions_with_issue: number;
  occurrences: number;
  last_seen: string;
  examples: WeaknessExample[];
}

export interface WeaknessSummary {
  /** Completed sessions inside the last-N window, the total that sessions_with_issue refers to. */
  completed_sessions: number;
  weaknesses: Weakness[];
}

export interface WeaknessQuery {
  candidateId: number;
  minSessions: number;
  lastNSessions: number;
  /** Return only the first N weaknesses. */
  limit?: number | undefined;
}

/** Read-only queries across sessions. They see completed sessions only. */
export interface HistoryRepository {
  /** Newest first. */
  listCompleted(candidateId: number, limit: number): CompletedSession[];
  /** Ordered by sessions_with_issue, highest first, then by code. */
  weaknesses(query: WeaknessQuery): WeaknessSummary;
}

const TOP_ISSUE_CODES = 3;
const MAX_EXAMPLES = 2;

/** Parameters: candidate id, number of sessions. */
const RECENT = `
  WITH recent AS (
    SELECT id, started_at FROM sessions
    WHERE candidate_id = ? AND status = 'completed'
    ORDER BY started_at DESC, id DESC
    LIMIT ?
  )
`;
const RECENT_ISSUES = `
  recent r
  JOIN turns t ON t.session_id = r.id
  JOIN evaluations e ON e.turn_id = t.id
  JOIN evaluation_issues i ON i.evaluation_id = e.id
`;

export function createHistoryRepository(db: Db): HistoryRepository {
  const listStmt = db.prepare<[number, number], Omit<CompletedSession, 'top_issue_codes'>>(`
    SELECT s.id AS session_id, s.started_at, j.title AS job_title, s.language, s.mode, s.status,
           (SELECT COUNT(*) FROM turns t WHERE t.session_id = s.id) AS turns
    FROM sessions s LEFT JOIN job_postings j ON j.id = s.job_posting_id
    WHERE s.candidate_id = ? AND s.status = 'completed'
    ORDER BY s.started_at DESC, s.id DESC
    LIMIT ?
  `);
  const topCodesStmt = db.prepare<[number, number], { code: IssueCode }>(`
    SELECT i.code FROM evaluation_issues i
    JOIN evaluations e ON e.id = i.evaluation_id
    JOIN turns t ON t.id = e.turn_id
    WHERE t.session_id = ?
    GROUP BY i.code
    ORDER BY COUNT(*) DESC, i.code
    LIMIT ?
  `);
  const countRecentStmt = db.prepare<[number, number], { n: number }>(`${RECENT} SELECT COUNT(*) AS n FROM recent`);
  const weaknessesStmt = db.prepare<[number, number, number], Omit<Weakness, 'examples'>>(`
    ${RECENT}
    SELECT i.code, c.label_bg, c.label_en,
           COUNT(DISTINCT r.id) AS sessions_with_issue,
           COUNT(*) AS occurrences,
           MAX(r.started_at) AS last_seen
    FROM ${RECENT_ISSUES} JOIN issue_codes c ON c.code = i.code
    GROUP BY i.code
    HAVING COUNT(DISTINCT r.id) >= ?
    ORDER BY sessions_with_issue DESC, i.code
  `);
  const examplesStmt = db.prepare<[number, number, IssueCode, number], WeaknessExample>(`
    ${RECENT}
    SELECT r.id AS session_id, t.question, i.detail, i.evidence
    FROM ${RECENT_ISSUES}
    WHERE i.code = ?
    ORDER BY r.started_at DESC, r.id DESC, t.seq DESC, i.id DESC
    LIMIT ?
  `);

  return {
    listCompleted(candidateId, limit) {
      return listStmt.all(candidateId, limit).map((session) => ({
        ...session,
        top_issue_codes: topCodesStmt.all(session.session_id, TOP_ISSUE_CODES).map((row) => row.code),
      }));
    },
    weaknesses({ candidateId, minSessions, lastNSessions, limit }) {
      return {
        completed_sessions: countRecentStmt.get(candidateId, lastNSessions)?.n ?? 0,
        weaknesses: weaknessesStmt
          .all(candidateId, lastNSessions, minSessions)
          .slice(0, limit)
          .map((weakness) => ({
            ...weakness,
            examples: examplesStmt.all(candidateId, lastNSessions, weakness.code, MAX_EXAMPLES),
          })),
      };
    },
  };
}
