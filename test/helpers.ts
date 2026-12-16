import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { expect } from 'vitest';
import { openDatabase, type Db } from '../src/db/client.js';
import type { IssueCode } from '../src/domain/issue-codes.js';
import { createRepositories, type Repositories } from '../src/repository/index.js';
import { createServer } from '../src/server.js';

export function memoryDb(): Db {
  return openDatabase(':memory:');
}

export function setup(): { db: Db; repos: Repositories } {
  const db = memoryDb();
  return { db, repos: createRepositories(db) };
}

export const POSTING_TEXT =
  'Frontend Developer at Acme. React, TypeScript, 3+ years of experience, testing with Vitest, REST APIs.';

export function textJson(result: CallToolResult): unknown {
  const first = result.content[0];
  if (first?.type !== 'text') throw new Error('expected a text content block');
  return JSON.parse(first.text);
}

export function errorOf(result: CallToolResult): { code: string; message: string; hint: string } {
  expect(result.isError).toBe(true);
  return (textJson(result) as { error: { code: string; message: string; hint: string } }).error;
}

export async function connect(): Promise<Client> {
  const server = createServer(memoryDb());
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: 'test', version: '0.0.0' });
  await client.connect(clientTransport);
  return client;
}

export function addSession(repos: Repositories, externalRef: string): number {
  const candidate = repos.candidates.upsert({ externalRef });
  const session = repos.sessions.insertActive({
    candidateId: candidate.id,
    language: 'bg',
    feedbackLanguage: 'bg',
    mode: 'mixed',
  });
  if (!session) throw new Error('candidate already has an active session');
  return session.id;
}

/** Two active sessions, ids 1 and 2, of different candidates. */
export function setupSessions(): { db: Db; repos: Repositories } {
  const context = setup();
  addSession(context.repos, 'telegram:1');
  addSession(context.repos, 'telegram:2');
  return context;
}

export function addTurn(repos: Repositories, sessionId: number): number {
  return repos.turns.append({
    sessionId,
    phase: 'technical',
    question: 'Защо избра Redis?',
    answer: 'Ние ползвахме Redis за кеширане.',
    language: 'bg',
    answerSource: 'text',
  }).id;
}

export function addEvaluation(repos: Repositories, turnId: number, codes: IssueCode[] = []): void {
  repos.evaluations.insert({
    turnId,
    issues: codes.map((code) => ({ code, detail: `detail ${turnId}`, evidence: `evidence ${turnId}` })),
    strengths: [],
    strongerAnswer: 'Избрах Redis, защото…',
  });
}

/**
 * Adds a session for the candidate with one evaluated turn per entry of codesPerTurn and returns its id.
 * Session n starts on day n of January 2026, so the order does not depend on the clock.
 */
export function addSessionWithStatus(
  { db, repos }: { db: Db; repos: Repositories },
  externalRef: string,
  codesPerTurn: IssueCode[][],
  status: 'active' | 'completed' | 'abandoned' = 'completed',
): number {
  const sessionId = addSession(repos, externalRef);
  for (const codes of codesPerTurn) addEvaluation(repos, addTurn(repos, sessionId), codes);
  const startedAt = new Date(Date.UTC(2026, 0, sessionId)).toISOString();
  db.prepare('UPDATE sessions SET status = ?, started_at = ?, summary = ? WHERE id = ?').run(
    status,
    startedAt,
    status === 'completed' ? 'Кратко обобщение.' : null,
    sessionId,
  );
  return sessionId;
}
