import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const DEFAULT_REPORTS_DIR = './data/reports';

export function resolveReportsDir(env: NodeJS.ProcessEnv = process.env): string {
  const raw = env.REPORTS_DIR?.trim();
  return resolve(raw && raw.length > 0 ? raw : DEFAULT_REPORTS_DIR);
}

/** Writes the file into REPORTS_DIR, replacing an earlier version, and returns its absolute path. */
export function writeReport(fileName: string, markdown: string): string {
  const dir = resolveReportsDir();
  mkdirSync(dir, { recursive: true });
  const path = join(dir, fileName);
  writeFileSync(path, markdown, 'utf8');
  return path;
}
