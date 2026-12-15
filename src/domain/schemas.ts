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

const id = z.number().int().positive();

export const Language = z.enum(['bg', 'en']);
export type Language = z.infer<typeof Language>;

// start_session

export const InterviewMode = z.enum(['technical', 'behavioral', 'hr', 'mixed']);
export type InterviewMode = z.infer<typeof InterviewMode>;

export const StartSessionInput = z.object({
  candidate_ref: nonEmpty.describe('Stable candidate identifier, e.g. "telegram:<user_id>". Use the same value as in save_job_posting.'),
  job_posting_id: id.optional().describe('The id returned by save_job_posting. Omit for a general interview.'),
  language: Language.describe('Language the interview starts in.'),
  feedback_language: Language.describe('Language of the feedback and the report.'),
  mode: InterviewMode,
  abandon_active: z
    .boolean()
    .default(false)
    .describe('Set to true to mark an unfinished active session as abandoned and start a new one.'),
});
export type StartSessionInput = z.infer<typeof StartSessionInput>;

export const StartSessionOutput = z.object({
  session_id: id,
  previous_sessions: z
    .number()
    .int()
    .nonnegative()
    .describe("Number of the candidate's completed sessions. If greater than 0, call get_weaknesses."),
});
export type StartSessionOutput = z.infer<typeof StartSessionOutput>;

// save_turn

export const Phase = z.enum(['intro', 'technical', 'behavioral', 'salary', 'candidate_questions']);
export type Phase = z.infer<typeof Phase>;

export const AnswerSource = z.enum(['voice', 'text']);
export type AnswerSource = z.infer<typeof AnswerSource>;

export const SaveTurnInput = z.object({
  session_id: id.describe('The id returned by start_session.'),
  phase: Phase,
  question: nonEmpty.describe('The question as you asked it.'),
  answer: nonEmpty.describe("The candidate's answer, verbatim as transcribed."),
  language: Language.describe('Language of the answer.'),
  answer_source: AnswerSource,
  follow_up_of: id.optional().describe('For a follow-up question: the turn_id of the main question in this session.'),
});
export type SaveTurnInput = z.infer<typeof SaveTurnInput>;

export const SaveTurnOutput = z.object({
  turn_id: id,
  seq: id,
  turns_in_session: id,
});
export type SaveTurnOutput = z.infer<typeof SaveTurnOutput>;
