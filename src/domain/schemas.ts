import { z } from 'zod';

/** Every tool input and output shape lives here. Tools and evals import from this file. */

const nonEmpty = z.string().trim().min(1);

export const Seniority = z.enum(['intern', 'junior', 'mid', 'senior', 'lead']);
export type Seniority = z.infer<typeof Seniority>;

// save_job_posting

export const SaveJobPostingInput = z.object({
  candidate_ref: nonEmpty.describe('Stable candidate identifier, e.g. "telegram:<user_id>".'),
  candidate_name: nonEmpty.optional().describe("Candidate's display name, if known."),
  title: nonEmpty.describe('Job title, e.g. "Frontend Developer".'),
  company: nonEmpty.optional(),
  seniority: Seniority.optional(),
  raw_text: z.string().trim().min(50).describe('The full posting text as the candidate provided it (at least 50 characters).'),
  requirements: z.array(nonEmpty).min(1).max(20).describe('Requirements you extracted from the posting, 1 to 20 items.'),
  stack: z.array(nonEmpty).max(30).describe('Technologies you extracted from the posting, 0 to 30 items.'),
});
export type SaveJobPostingInput = z.infer<typeof SaveJobPostingInput>;

export const SaveJobPostingOutput = z.object({
  job_posting_id: z.number().int().positive(),
  candidate_id: z.number().int().positive(),
});
export type SaveJobPostingOutput = z.infer<typeof SaveJobPostingOutput>;
