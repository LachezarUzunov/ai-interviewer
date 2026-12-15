#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { openDatabase, resolveDbPath } from './db/client.js';
import { createServer } from './server.js';

// Stdout is the MCP protocol channel: log only to stderr.
async function main(): Promise<void> {
  const dbPath = resolveDbPath();
  const db = openDatabase(dbPath);
  const server = createServer(db);

  const shutdown = async (): Promise<void> => {
    await server.close();
    db.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());

  await server.connect(new StdioServerTransport());
  console.error(`[interview-mcp] ready, db=${dbPath}`);
}

main().catch((error: unknown) => {
  console.error('[interview-mcp] fatal:', error);
  process.exit(1);
});
