import { describe, expect, it } from 'vitest';
import { ISSUE_CODE_DEFINITIONS, ISSUE_CODES } from '../src/domain/issue-codes.js';
import { memoryDb } from './helpers.js';

interface IssueCodeRow {
  code: string;
  category: string;
  label_en: string;
  label_bg: string;
}

describe('issue codes', () => {
  it('issue-codes.ts matches the seeded issue_codes table exactly', () => {
    const rows = memoryDb()
      .prepare<[], IssueCodeRow>('SELECT code, category, label_en, label_bg FROM issue_codes ORDER BY code')
      .all();
    const expected = [...ISSUE_CODE_DEFINITIONS]
      .map(({ code, category, label_en, label_bg }) => ({ code, category, label_en, label_bg }))
      .sort((a, b) => a.code.localeCompare(b.code));
    expect(rows).toEqual(expected);
  });

  it('has 12 unique codes', () => {
    expect(ISSUE_CODES).toHaveLength(12);
    expect(new Set(ISSUE_CODES).size).toBe(12);
  });
});
