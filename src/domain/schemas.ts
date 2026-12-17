import { z } from 'zod';
import { ISSUE_CODES } from './issue-codes.js';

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

export const IssueCodeSchema = z.enum(ISSUE_CODES);

/** get_weaknesses defaults, shared with start_session and export_report so they quote the same numbers. */
export const DEFAULT_MIN_SESSIONS = 2;
export const DEFAULT_LAST_N_SESSIONS = 10;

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
  top_weaknesses: z
    .array(
      z.object({
        code: IssueCodeSchema,
        label: z.string().describe('Label in the feedback_language.'),
        sessions_with_issue: id,
        completed_sessions: id,
      }),
    )
    .max(2)
    .describe(
      'Up to 2 most frequent issues across completed sessions, e.g. 2 of 2 sessions. Empty for a new candidate.',
    ),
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

// save_evaluation

const EvaluationIssueInput = z.object({
  code: IssueCodeSchema.describe(`One of: ${ISSUE_CODES.join(', ')}.`),
  detail: nonEmpty.describe('What exactly is missing or weak in this answer.'),
  evidence: nonEmpty.optional().describe('Short quote from the answer.'),
});

const EvaluationInput = z.object({
  turn_id: id.describe('The id returned by save_turn.'),
  issues: z.array(EvaluationIssueInput).max(5).describe('0 to 5 issues. Empty if the answer was strong.'),
  strengths: z.array(nonEmpty).max(3).describe('0 to 3 concrete things the candidate did well.'),
  stronger_answer: nonEmpty.describe('Sketch of a stronger answer, not a full rewrite.'),
  filler_words: z
    .record(nonEmpty, z.number().int().positive())
    .optional()
    .describe('Filler words in the transcript and how often each occurs, e.g. {"нали": 2}.'),
});

export const SaveEvaluationInput = z.object({
  session_id: id.describe('The id returned by start_session.'),
  evaluations: z
    .array(EvaluationInput)
    .min(1)
    .max(30)
    .superRefine((evaluations, ctx) => {
      const seen = new Set<number>();
      for (const [index, { turn_id }] of evaluations.entries()) {
        if (seen.has(turn_id)) {
          ctx.addIssue({ code: 'custom', path: [index, 'turn_id'], message: `Turn ${turn_id} appears more than once` });
        }
        seen.add(turn_id);
      }
    })
    .describe('One entry per turn, 1 to 30. Include every turn you want evaluated.'),
});
export type SaveEvaluationInput = z.infer<typeof SaveEvaluationInput>;

export const SaveEvaluationOutput = z.object({
  saved: id,
  unevaluated_turn_ids: z.array(id).describe('Turns of the session that have no evaluation.'),
});
export type SaveEvaluationOutput = z.infer<typeof SaveEvaluationOutput>;

// end_session

export const EndSessionInput = z.object({
  session_id: id.describe('The id returned by start_session.'),
  summary: nonEmpty.describe('Summary of the interview in 2 to 3 sentences. No numeric scores.'),
});
export type EndSessionInput = z.infer<typeof EndSessionInput>;

export const EndSessionOutput = z.object({
  session_id: id,
  status: z.literal('completed'),
  turns: id,
  evaluated_turns: id,
});
export type EndSessionOutput = z.infer<typeof EndSessionOutput>;

// get_history

const CandidateRef = nonEmpty.describe('The same candidate_ref as in start_session, e.g. "telegram:<user_id>".');

export const GetHistoryInput = z.object({
  candidate_ref: CandidateRef,
  limit: z.number().int().min(1).max(20).default(5).describe('How many sessions to return, 1 to 20.'),
});
export type GetHistoryInput = z.infer<typeof GetHistoryInput>;

export const GetHistoryOutput = z.object({
  sessions: z.array(
    z.object({
      session_id: id,
      started_at: z.string(),
      job_title: z.string().nullable(),
      language: Language,
      mode: InterviewMode,
      status: z.literal('completed'),
      turns: id,
      top_issue_codes: z.array(IssueCodeSchema).describe('Up to 3 codes, most frequent first.'),
    }),
  ),
});
export type GetHistoryOutput = z.infer<typeof GetHistoryOutput>;

// get_weaknesses

export const GetWeaknessesInput = z.object({
  candidate_ref: CandidateRef,
  min_sessions: z
    .number()
    .int()
    .min(1)
    .default(DEFAULT_MIN_SESSIONS)
    .describe('Return only issues seen in at least this many sessions. Pass 1 if the candidate has only one completed session.'),
  last_n_sessions: z.number().int().min(1).default(DEFAULT_LAST_N_SESSIONS).describe('Look only at the most recent N completed sessions.'),
});
export type GetWeaknessesInput = z.infer<typeof GetWeaknessesInput>;

export const GetWeaknessesOutput = z.object({
  completed_sessions: z
    .number()
    .int()
    .nonnegative()
    .describe('Number of completed sessions looked at (at most last_n_sessions). Use it as the total in "in 4 of 5 interviews".'),
  weaknesses: z.array(
    z.object({
      code: IssueCodeSchema,
      label_bg: z.string(),
      label_en: z.string(),
      sessions_with_issue: id,
      occurrences: id,
      last_seen: z.string().describe('Start time of the most recent session with this issue.'),
      examples: z
        .array(z.object({ session_id: id, question: z.string(), detail: z.string(), evidence: z.string().nullable() }))
        .describe('The 1 or 2 most recent occurrences.'),
    }),
  ),
});
export type GetWeaknessesOutput = z.infer<typeof GetWeaknessesOutput>;

// export_report

export const ExportReportInput = z.object({
  candidate_ref: CandidateRef,
  session_id: id.describe('The id of a completed session.'),
  language: Language.optional().describe("Language of the report headings. Defaults to the session's feedback_language."),
});
export type ExportReportInput = z.infer<typeof ExportReportInput>;

export const ExportReportOutput = z.object({
  path: z.string().describe('Absolute path of the Markdown file.'),
  markdown: z.string(),
  bytes: id,
});
export type ExportReportOutput = z.infer<typeof ExportReportOutput>;
