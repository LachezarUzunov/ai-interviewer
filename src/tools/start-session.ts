import { ToolError } from '../domain/errors.js';
import { DEFAULT_LAST_N_SESSIONS, StartSessionInput, StartSessionOutput } from '../domain/schemas.js';
import { defineTool } from './define-tool.js';

export const startSessionTool = defineTool({
  name: 'start_session',
  title: 'Start session',
  description:
    'Start a new mock interview session and return the session_id that every later call needs. ' +
    'Fails with INVALID_STATE if the candidate already has an active session (end it or pass abandon_active: true). ' +
    'Mention top_weaknesses to the candidate in your first question message.',
  inputSchema: StartSessionInput,
  outputSchema: StartSessionOutput,
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  handler: (input, { repos }) =>
    repos.transaction(() => {
      const candidate = repos.candidates.upsert({ externalRef: input.candidate_ref });

      if (input.job_posting_id !== undefined) {
        const posting = repos.jobPostings.findById(input.job_posting_id);
        if (posting?.candidate_id !== candidate.id) {
          throw new ToolError(
            'NOT_FOUND',
            `Job posting ${input.job_posting_id} does not exist for this candidate`,
            'Call save_job_posting first and pass the job_posting_id it returns, or omit job_posting_id',
          );
        }
      }

      if (input.abandon_active) repos.sessions.abandonActive(candidate.id);
      const session = repos.sessions.insertActive({
        candidateId: candidate.id,
        jobPostingId: input.job_posting_id,
        language: input.language,
        feedbackLanguage: input.feedback_language,
        mode: input.mode,
      });
      if (!session) {
        throw new ToolError(
          'INVALID_STATE',
          'The candidate already has an active session',
          'Call end_session or pass abandon_active: true',
        );
      }
      // get_weaknesses with min_sessions = 1. The new session is active, so it does not count.
      const { completed_sessions, weaknesses } = repos.history.weaknesses({
        candidateId: candidate.id,
        minSessions: 1,
        lastNSessions: DEFAULT_LAST_N_SESSIONS,
        limit: 2,
      });
      return {
        session_id: session.id,
        previous_sessions: repos.sessions.countCompleted(candidate.id),
        top_weaknesses: weaknesses.map((w) => ({
          code: w.code,
          label: input.feedback_language === 'bg' ? w.label_bg : w.label_en,
          sessions_with_issue: w.sessions_with_issue,
          completed_sessions,
        })),
      };
    }),
});
