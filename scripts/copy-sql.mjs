// Copies the SQL migrations next to the compiled client (dist/db/), because tsc only emits .js.
import { cpSync, mkdirSync, readdirSync } from 'node:fs';

const from = new URL('../src/db/', import.meta.url);
const to = new URL('../dist/db/', import.meta.url);
mkdirSync(to, { recursive: true });
for (const name of readdirSync(from)) {
  if (name.endsWith('.sql')) cpSync(new URL(name, from), new URL(name, to));
}
