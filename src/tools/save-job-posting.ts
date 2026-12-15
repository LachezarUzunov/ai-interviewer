import { SaveJobPostingInput, SaveJobPostingOutput } from '../domain/schemas.js';
import { defineTool } from './define-tool.js';

export const saveJobPostingTool = defineTool({
  name: 'save_job_posting',
  title: 'Save job posting',
  description:
    'Store a job posting the candidate wants to practice for, together with the requirements and tech stack you extracted from it. ' +
    'Call once per posting, before start_session. ' +
    'Returns a job_posting_id to pass to start_session.',
  inputSchema: SaveJobPostingInput,
  outputSchema: SaveJobPostingOutput,
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  handler: (input, { repos }) =>
    repos.transaction(() => {
      const candidate = repos.candidates.upsert({
        externalRef: input.candidate_ref,
        displayName: input.candidate_name,
      });
      const posting = repos.jobPostings.insert({
        candidateId: candidate.id,
        title: input.title,
        company: input.company,
        seniority: input.seniority,
        rawText: input.raw_text,
        requirements: input.requirements,
        stack: input.stack,
      });
      return { job_posting_id: posting.id, candidate_id: candidate.id };
    }),
});
