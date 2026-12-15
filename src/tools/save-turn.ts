import { ToolError } from '../domain/errors.js';
import { SaveTurnInput, SaveTurnOutput } from '../domain/schemas.js';
import { defineTool } from './define-tool.js';

export const saveTurnTool = defineTool({
  name: 'save_turn',
  title: 'Save turn',
  description:
    "Record one interviewer question and the candidate's answer, verbatim as transcribed. " +
    'Call after every answer, including follow-ups. ' +
    'The server assigns the sequence number.',
  inputSchema: SaveTurnInput,
  outputSchema: SaveTurnOutput,
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  handler: (input, { repos }) =>
    repos.transaction(() => {
      const session = repos.sessions.findById(input.session_id);
      if (!session) {
        throw new ToolError('NOT_FOUND', `Session ${input.session_id} does not exist`, 'Call start_session first');
      }
      if (session.status !== 'active') {
        throw new ToolError(
          'INVALID_STATE',
          `Session ${session.id} is ${session.status}, not active`,
          'Call start_session to start a new session',
        );
      }
      if (input.follow_up_of !== undefined && repos.turns.findById(input.follow_up_of)?.session_id !== session.id) {
        throw new ToolError(
          'VALIDATION',
          `follow_up_of: turn ${input.follow_up_of} is not a turn of session ${session.id}`,
          'Pass the turn_id of a question from this session, or omit follow_up_of',
        );
      }

      const turn = repos.turns.append({
        sessionId: session.id,
        phase: input.phase,
        question: input.question,
        answer: input.answer,
        language: input.language,
        answerSource: input.answer_source,
        followUpOf: input.follow_up_of,
      });
      return { turn_id: turn.id, seq: turn.seq, turns_in_session: repos.turns.countBySession(session.id) };
    }),
});
