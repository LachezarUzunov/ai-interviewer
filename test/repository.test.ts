import { describe, expect, it } from 'vitest';
import { POSTING_TEXT, setup } from './helpers.js';

const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

describe('candidates repository', () => {
  it('creates a candidate on first upsert', () => {
    const { repos } = setup();
    const c = repos.candidates.upsert({ externalRef: 'telegram:1', displayName: 'Ivan' });
    expect(c).toMatchObject({ external_ref: 'telegram:1', display_name: 'Ivan' });
    expect(c.created_at).toMatch(ISO_UTC);
    expect(repos.candidates.findByRef('telegram:1')).toEqual(c);
  });

  it('returns the same id for the same external_ref', () => {
    const { repos } = setup();
    const a = repos.candidates.upsert({ externalRef: 'telegram:1' });
    const b = repos.candidates.upsert({ externalRef: 'telegram:1' });
    const other = repos.candidates.upsert({ externalRef: 'telegram:2' });
    expect(b.id).toBe(a.id);
    expect(other.id).not.toBe(a.id);
  });

  it('updates the name when given and keeps it when omitted', () => {
    const { repos } = setup();
    repos.candidates.upsert({ externalRef: 'telegram:1', displayName: 'Ivan' });
    expect(repos.candidates.upsert({ externalRef: 'telegram:1' }).display_name).toBe('Ivan');
    expect(repos.candidates.upsert({ externalRef: 'telegram:1', displayName: 'Ivan P.' }).display_name).toBe('Ivan P.');
  });

  it('returns undefined for an unknown ref', () => {
    expect(setup().repos.candidates.findByRef('telegram:404')).toBeUndefined();
  });
});

describe('job postings repository', () => {
  it('stores and reads back a posting with JSON arrays', () => {
    const { repos } = setup();
    const c = repos.candidates.upsert({ externalRef: 'telegram:1' });
    const p = repos.jobPostings.insert({
      candidateId: c.id,
      title: 'Frontend Developer',
      company: 'Acme',
      seniority: 'mid',
      rawText: POSTING_TEXT,
      requirements: ['3+ years React', 'TypeScript'],
      stack: ['React', 'TypeScript', 'Vitest'],
    });
    expect(p).toMatchObject({
      candidate_id: c.id,
      title: 'Frontend Developer',
      company: 'Acme',
      seniority: 'mid',
      raw_text: POSTING_TEXT,
      requirements: ['3+ years React', 'TypeScript'],
      stack: ['React', 'TypeScript', 'Vitest'],
    });
    expect(p.created_at).toMatch(ISO_UTC);
    expect(repos.jobPostings.findById(p.id)).toEqual(p);
  });

  it('stores optional fields as null', () => {
    const { repos } = setup();
    const c = repos.candidates.upsert({ externalRef: 'telegram:1' });
    const p = repos.jobPostings.insert({
      candidateId: c.id,
      title: 'Backend Developer',
      rawText: POSTING_TEXT,
      requirements: ['PHP'],
      stack: [],
    });
    expect(p).toMatchObject({ company: null, seniority: null, stack: [] });
  });

  it('rejects an unknown candidate (foreign key)', () => {
    const { repos } = setup();
    expect(() =>
      repos.jobPostings.insert({ candidateId: 999, title: 'X', rawText: POSTING_TEXT, requirements: ['a'], stack: [] }),
    ).toThrow(/FOREIGN KEY/);
  });

  it('returns undefined for an unknown id', () => {
    expect(setup().repos.jobPostings.findById(1)).toBeUndefined();
  });
});
