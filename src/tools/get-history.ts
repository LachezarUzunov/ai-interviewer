import { GetHistoryInput, GetHistoryOutput } from '../domain/schemas.js';
import { defineTool } from './define-tool.js';
import { requireCandidate } from './require-candidate.js';

export const getHistoryTool = defineTool({
  name: 'get_history',
  title: 'Get history',
  description:
    "List the candidate's completed interview sessions, newest first, with the job title and the most frequent issue codes per session. " +
    'Use at the start of a session to reference past interviews.',
  inputSchema: GetHistoryInput,
  outputSchema: GetHistoryOutput,
  annotations: { readOnlyHint: true, openWorldHint: false },
  handler: (input, { repos }) => {
    const candidate = requireCandidate(repos, input.candidate_ref);
    return { sessions: repos.history.listCompleted(candidate.id, input.limit) };
  },
});
