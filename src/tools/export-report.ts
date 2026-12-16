import { ToolError } from '../domain/errors.js';
import { ExportReportInput, ExportReportOutput, GetWeaknessesInput } from '../domain/schemas.js';
import { renderReport } from '../report/render.js';
import { writeReport } from '../report/write.js';
import { defineTool } from './define-tool.js';

export const exportReportTool = defineTool({
  name: 'export_report',
  title: 'Export report',
  description:
    'Render the report of a completed session as Markdown from stored data (questions, answers, issues, stronger answers, recurring patterns). ' +
    'Call after end_session. ' +
    'Writes it to a file and returns the path, which you can send to the user as a file.',
  inputSchema: ExportReportInput,
  outputSchema: ExportReportOutput,
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  handler: (input, { repos }) => {
    const candidate = repos.candidates.findByRef(input.candidate_ref);
    const session = repos.sessions.findById(input.session_id);
    // One error for unknown and foreign sessions, so it does not reveal that another candidate's session exists.
    if (!candidate || session?.candidate_id !== candidate.id) {
      throw new ToolError(
        'NOT_FOUND',
        `Session ${input.session_id} does not exist for this candidate`,
        'Check candidate_ref, or call get_history to find the session_id of a completed session',
      );
    }
    if (session.status !== 'completed') {
      throw new ToolError(
        'INVALID_STATE',
        `Session ${session.id} is ${session.status}, not completed`,
        session.status === 'active'
          ? 'Call save_evaluation and end_session first'
          : 'An abandoned session has no report; call get_history to find a completed one',
      );
    }

    const job = session.job_posting_id === null ? undefined : repos.jobPostings.findById(session.job_posting_id);
    // The same defaults as get_weaknesses, so the report and the agent quote the same numbers.
    const defaults = GetWeaknessesInput.pick({ min_sessions: true, last_n_sessions: true }).parse({});
    const language = input.language ?? session.feedback_language;
    const markdown = renderReport(
      {
        session,
        candidateName: candidate.display_name,
        job: job ? { title: job.title, company: job.company } : null,
        turns: repos.turns
          .listBySession(session.id)
          .map((turn) => ({ turn, evaluation: repos.evaluations.findByTurnId(turn.id) })),
        patterns: repos.history.weaknesses({
          candidateId: candidate.id,
          minSessions: defaults.min_sessions,
          lastNSessions: defaults.last_n_sessions,
        }),
      },
      language,
    );
    const path = writeReport(`session-${session.id}-${language}.md`, markdown);
    return { path, markdown, bytes: Buffer.byteLength(markdown, 'utf8') };
  },
});
