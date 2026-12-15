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
});
