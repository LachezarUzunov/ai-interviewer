import { GetWeaknessesInput, GetWeaknessesOutput } from '../domain/schemas.js';
import { defineTool } from './define-tool.js';
import { requireCandidate } from './require-candidate.js';

export const getWeaknessesTool = defineTool({
  name: 'get_weaknesses',
  title: 'Get weaknesses',
  description:
    "Aggregate recurring weaknesses across the candidate's completed sessions. " +
    'Returns, per issue code, in how many sessions it appeared and recent evidence. ' +
    'Use this to tell the candidate which patterns repeat and to target questions at them.',
  inputSchema: GetWeaknessesInput,
  outputSchema: GetWeaknessesOutput,
  annotations: { readOnlyHint: true, openWorldHint: false },
  handler: (input, { repos }) => {
    const candidate = requireCandidate(repos, input.candidate_ref);
    return repos.history.weaknesses({
      candidateId: candidate.id,
      minSessions: input.min_sessions,
      lastNSessions: input.last_n_sessions,
    });
  },
});
