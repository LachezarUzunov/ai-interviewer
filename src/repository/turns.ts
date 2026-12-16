import type { Db } from '../db/client.js';
import type { AnswerSource, Language, Phase } from '../domain/schemas.js';
import { NOW_ISO } from './sql.js';

export interface NewTurn {
  sessionId: number;
  phase: Phase;
  question: string;
  answer: string;
  language: Language;
  answerSource: AnswerSource;
  followUpOf?: number | undefined;
}

export interface Turn {
  id: number;
  session_id: number;
  seq: number;
  phase: Phase;
  question: string;
  answer: string;
  language: Language;
  answer_source: AnswerSource;
  follow_up_of: number | null;
  created_at: string;
}

export interface TurnRepository {
  /** Appends a turn with the next seq of its session. */
  append(input: NewTurn): Turn;
  findById(id: number): Turn | undefined;
  /** In seq order. */
  listBySession(sessionId: number): Turn[];
  countBySession(sessionId: number): number;
}

const COLUMNS =
  'id, session_id, seq, phase, question, answer, language, answer_source, follow_up_of, created_at';

export function createTurnRepository(db: Db): TurnRepository {
  const nextSeqStmt = db.prepare<[number], { seq: number }>(
    'SELECT COALESCE(MAX(seq), 0) + 1 AS seq FROM turns WHERE session_id = ?',
  );
  const insertStmt = db.prepare<
    [number, number, Phase, string, string, Language, AnswerSource, number | null],
    Turn
  >(`
    INSERT INTO turns
      (session_id, seq, phase, question, answer, language, answer_source, follow_up_of, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ${NOW_ISO})
    RETURNING ${COLUMNS}
  `);
  const findByIdStmt = db.prepare<[number], Turn>(`SELECT ${COLUMNS} FROM turns WHERE id = ?`);
  const listStmt = db.prepare<[number], Turn>(`SELECT ${COLUMNS} FROM turns WHERE session_id = ? ORDER BY seq`);
  const countStmt = db.prepare<[number], { n: number }>('SELECT COUNT(*) AS n FROM turns WHERE session_id = ?');

  const append = db.transaction((input: NewTurn): Turn => {
    const row = insertStmt.get(
      input.sessionId,
      nextSeqStmt.get(input.sessionId)?.seq ?? 1,
      input.phase,
      input.question,
      input.answer,
      input.language,
      input.answerSource,
      input.followUpOf ?? null,
    );
    if (!row) throw new Error('Turn insert returned no row');
    return row;
  });

  return {
    append: (input) => append(input),
    findById(id) {
      return findByIdStmt.get(id);
    },
    listBySession(sessionId) {
      return listStmt.all(sessionId);
    },
    countBySession(sessionId) {
      return countStmt.get(sessionId)?.n ?? 0;
    },
  };
}
