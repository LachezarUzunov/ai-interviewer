import { describe, expect, it } from 'vitest';
import { migrate, SCHEMA_VERSION } from '../src/db/client.js';
import { memoryDb } from './helpers.js';

describe('openDatabase', () => {
  it('creates every table from the design', () => {
    const db = memoryDb();
    const tables = db
      .prepare<[], { name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all()
      .map((r) => r.name);
    expect(tables).toEqual([
      'candidates',
      'evaluation_issues',
      'evaluations',
      'issue_codes',
      'job_postings',
      'sessions',
      'turns',
    ]);
  });

  it('turns foreign keys on and records the schema version', () => {
    const db = memoryDb();
    expect(db.pragma('foreign_keys', { simple: true })).toBe(1);
    expect(db.pragma('user_version', { simple: true })).toBe(SCHEMA_VERSION);
  });

  it('is safe to migrate again', () => {
    const db = memoryDb();
    expect(() => migrate(db)).not.toThrow();
    expect(db.prepare<[], { n: number }>('SELECT COUNT(*) AS n FROM issue_codes').get()?.n).toBe(12);
  });

  it('defaults every timestamp to ISO-8601 UTC', () => {
    const db = memoryDb();
    db.exec(`
      INSERT INTO candidates (external_ref) VALUES ('telegram:1');
      INSERT INTO job_postings (candidate_id, title, raw_text) VALUES (1, 'Dev', 'text');
      INSERT INTO sessions (candidate_id, language, feedback_language, mode) VALUES (1, 'bg', 'bg', 'mixed');
      INSERT INTO turns (session_id, seq, phase, question, answer, language, answer_source)
        VALUES (1, 1, 'intro', 'q', 'a', 'bg', 'text');
      INSERT INTO evaluations (turn_id, stronger_answer) VALUES (1, 's');
    `);
    const rows = db
      .prepare<[], { at: string }>(
        `SELECT created_at AS at FROM candidates UNION ALL SELECT created_at FROM job_postings
         UNION ALL SELECT started_at FROM sessions UNION ALL SELECT created_at FROM turns
         UNION ALL SELECT created_at FROM evaluations`,
      )
      .all();
    expect(rows).toHaveLength(5);
    for (const { at } of rows) expect(at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });

  it('allows one active session per candidate, and any number of finished ones', () => {
    const db = memoryDb();
    db.exec("INSERT INTO candidates (external_ref) VALUES ('telegram:1'), ('telegram:2')");
    const insert = db.prepare<[number, string]>(
      "INSERT INTO sessions (candidate_id, language, feedback_language, mode, status) VALUES (?, 'bg', 'bg', 'mixed', ?)",
    );
    for (const status of ['completed', 'completed', 'abandoned', 'abandoned', 'active']) insert.run(1, status);
    insert.run(2, 'active');
    expect(() => insert.run(1, 'active')).toThrow(/UNIQUE/);
  });
});
