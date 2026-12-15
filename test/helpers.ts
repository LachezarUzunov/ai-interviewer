import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { expect } from 'vitest';
import { openDatabase, type Db } from '../src/db/client.js';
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
