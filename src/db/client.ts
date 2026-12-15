import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import Database from 'better-sqlite3';

export type Db = Database.Database;

/** Bumped when a new migration is added. Stored in PRAGMA user_version. */
export const SCHEMA_VERSION = 1;

const DEFAULT_DB_PATH = './data/interview.db';

export function resolveDbPath(env: NodeJS.ProcessEnv = process.env): string {
  const raw = env.INTERVIEW_DB_PATH?.trim();
  return resolve(raw && raw.length > 0 ? raw : DEFAULT_DB_PATH);
}

function readSql(name: string): string {
  return readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');
}

/** Applies schema.sql and the issue-code seed once, tracked by PRAGMA user_version. */
export function migrate(db: Db): void {
  const current = db.pragma('user_version', { simple: true });
  if (typeof current === 'number' && current >= SCHEMA_VERSION) return;
  const schema = readSql('schema.sql');
  const seed = readSql('seed-issue-codes.sql');
  db.transaction(() => {
    db.exec(schema);
    db.exec(seed);
    db.pragma(`user_version = ${SCHEMA_VERSION}`);
  })();
}

/** Opens (and creates if needed) the database. Pass ':memory:' for tests. */
export function openDatabase(path: string): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  migrate(db);
  return db;
}
