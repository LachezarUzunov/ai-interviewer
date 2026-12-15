// Deletes the local database at INTERVIEW_DB_PATH and recreates it with schema and seed data.
import { rmSync } from 'node:fs';
import { openDatabase, resolveDbPath } from '../src/db/client.js';

const path = resolveDbPath();
for (const suffix of ['', '-wal', '-shm']) rmSync(path + suffix, { force: true });
openDatabase(path).close();
console.log(`Recreated ${path}`);
