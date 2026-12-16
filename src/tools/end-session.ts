import { ToolError } from '../domain/errors.js';
import { EndSessionInput, EndSessionOutput } from '../domain/schemas.js';
import { defineTool } from './define-tool.js';
import { requireActiveSession } from './require-active-session.js';

export const endSessionTool = defineTool({
  name: 'end_session',
  title: 'End session',
  description:
    'Mark a session as completed and store a 2–3 sentence summary. ' +
    'Call after save_evaluation. ' +
    'Completed sessions are what get_history and get_weaknesses count.',
  inputSchema: EndSessionInput,
  outputSchema: EndSessionOutput,
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  handler: (input, { repos }) =>
    repos.transaction(() => {
      const session = requireActiveSession(
        repos,
        input.session_id,
        'The session is already closed; do not call end_session again for it',
      );
      const turns = repos.turns.countBySession(session.id);
      if (turns === 0) {
        throw new ToolError(
          'INVALID_STATE',
          `Session ${session.id} has no turns`,
          'Record at least one answer with save_turn first, or call start_session with abandon_active: true to replace this session',
        );
      }
      const evaluatedTurns = repos.evaluations.countBySession(session.id);
      if (evaluatedTurns === 0) {
        throw new ToolError('INVALID_STATE', `Session ${session.id} has no evaluation`, 'Call save_evaluation first');
      }
      repos.sessions.complete(session.id, input.summary);
      return {
        session_id: session.id,
        status: 'completed',
        turns,
        evaluated_turns: evaluatedTurns,
      };
    }),
});
