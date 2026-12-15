import { openDatabase, type Db } from '../src/db/client.js';
import { createRepositories, type Repositories } from '../src/repository/index.js';

export function memoryDb(): Db {
  return openDatabase(':memory:');
}

export function setup(): { db: Db; repos: Repositories } {
  const db = memoryDb();
  return { db, repos: createRepositories(db) };
}

export const POSTING_TEXT =
  'Frontend Developer at Acme. React, TypeScript, 3+ years of experience, testing with Vitest, REST APIs.';
