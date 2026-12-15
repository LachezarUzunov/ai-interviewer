import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { describe, expect, it } from 'vitest';
import { createServer } from '../src/server.js';
import { saveJobPostingTool } from '../src/tools/save-job-posting.js';
import { memoryDb, POSTING_TEXT, setup } from './helpers.js';

const validInput = {
  candidate_ref: 'telegram:123456789',
  candidate_name: 'Ivan',
  title: 'Frontend Developer',
  company: 'Acme',
  seniority: 'mid',
  raw_text: POSTING_TEXT,
  requirements: ['3+ years React', 'TypeScript'],
  stack: ['React', 'TypeScript'],
};

function textJson(result: CallToolResult): unknown {
  const first = result.content[0];
  if (first?.type !== 'text') throw new Error('expected a text content block');
  return JSON.parse(first.text);
}

function errorOf(result: CallToolResult): { code: string; message: string; hint: string } {
  expect(result.isError).toBe(true);
  return (textJson(result) as { error: { code: string; message: string; hint: string } }).error;
}

describe('save_job_posting handler', () => {
  it('stores the posting and returns ids as structuredContent and identical text JSON', () => {
    const { repos } = setup();
    const result = saveJobPostingTool.call(validInput, { repos });

    expect(result.isError).toBeUndefined();
    expect(result.structuredContent).toEqual({ job_posting_id: 1, candidate_id: 1 });
    expect(textJson(result)).toEqual(result.structuredContent);

    const posting = repos.jobPostings.findById(1);
    expect(posting).toMatchObject({ title: 'Frontend Developer', stack: ['React', 'TypeScript'] });
    expect(repos.candidates.findByRef('telegram:123456789')?.display_name).toBe('Ivan');
  });

  it('reuses the candidate for a second posting', () => {
    const { repos } = setup();
    saveJobPostingTool.call(validInput, { repos });
    const second = saveJobPostingTool.call({ ...validInput, candidate_name: undefined, title: 'Senior Frontend' }, { repos });
    expect(second.structuredContent).toEqual({ job_posting_id: 2, candidate_id: 1 });
  });

  it('accepts a minimal input without optional fields', () => {
    const { repos } = setup();
    const { candidate_name: _n, company: _c, seniority: _s, ...minimal } = validInput;
    const result = saveJobPostingTool.call({ ...minimal, stack: [] }, { repos });
    expect(result.isError).toBeUndefined();
    expect(repos.jobPostings.findById(1)).toMatchObject({ company: null, seniority: null, stack: [] });
  });

  it.each([
    ['raw_text shorter than 50 chars', { raw_text: 'too short' }, 'raw_text'],
    ['no requirements', { requirements: [] }, 'requirements'],
    ['more than 20 requirements', { requirements: Array.from({ length: 21 }, (_, i) => `r${i}`) }, 'requirements'],
    ['more than 30 stack items', { stack: Array.from({ length: 31 }, (_, i) => `s${i}`) }, 'stack'],
    ['an empty requirement', { requirements: ['ok', '  '] }, 'requirements.1'],
    ['an unknown seniority', { seniority: 'principal' }, 'seniority'],
    ['an empty candidate_ref', { candidate_ref: '' }, 'candidate_ref'],
    ['a missing title', { title: undefined }, 'title'],
  ])('returns VALIDATION with the field path for %s', (_label, patch, path) => {
    const { repos } = setup();
    const error = errorOf(saveJobPostingTool.call({ ...validInput, ...patch }, { repos }));
    expect(error.code).toBe('VALIDATION');
    expect(error.message).toContain(`${path}:`);
    expect(error.hint).toContain('save_job_posting');
    expect(repos.jobPostings.findById(1)).toBeUndefined();
  });

  it('returns VALIDATION when called without arguments', () => {
    const error = errorOf(saveJobPostingTool.call(undefined, setup()));
    expect(error.code).toBe('VALIDATION');
  });
});

describe('save_job_posting over MCP', () => {
  async function connect(): Promise<Client> {
    const server = createServer(memoryDb());
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    const client = new Client({ name: 'test', version: '0.0.0' });
    await client.connect(clientTransport);
    return client;
  }

  it('lists only save_job_posting, with input and output schemas', async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual(['save_job_posting']);
    const tool = tools[0];
    expect(tool?.inputSchema.required).toEqual(
      expect.arrayContaining(['candidate_ref', 'title', 'raw_text', 'requirements', 'stack']),
    );
    expect(tool?.inputSchema.required).not.toContain('company');
    expect(tool?.outputSchema?.properties).toHaveProperty('job_posting_id');
  });

  it('returns structuredContent that the client validates against outputSchema', async () => {
    const client = await connect();
    await client.listTools();
    const result = (await client.callTool({ name: 'save_job_posting', arguments: validInput })) as CallToolResult;
    expect(result.structuredContent).toEqual({ job_posting_id: 1, candidate_id: 1 });
    expect(textJson(result)).toEqual(result.structuredContent);
  });

  it('returns our VALIDATION error, not the SDK message', async () => {
    const client = await connect();
    const result = (await client.callTool({
      name: 'save_job_posting',
      arguments: { ...validInput, raw_text: 'short' },
    })) as CallToolResult;
    expect(errorOf(result)).toMatchObject({ code: 'VALIDATION' });
  });
});
