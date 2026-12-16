import { ToolError } from '../domain/errors.js';
import { ISSUE_CODES } from '../domain/issue-codes.js';
import { SaveEvaluationInput, SaveEvaluationOutput } from '../domain/schemas.js';
import { defineTool } from './define-tool.js';
import { requireActiveSession } from './require-active-session.js';

export const saveEvaluationTool = defineTool({
  name: 'save_evaluation',
  title: 'Save evaluation',
  description:
    'Save the evaluations for all turns of a session in one call at the end of the interview, before end_session; a second call fails with CONFLICT. ' +
    'Use only issue codes from the allowed list; describe what is missing and sketch a stronger answer. ' +
    'No numeric scores.',
  inputSchema: SaveEvaluationInput,
  outputSchema: SaveEvaluationOutput,
  validationHint: `Fix the listed fields and call save_evaluation again; nothing was saved. Valid issue codes: ${ISSUE_CODES.join(', ')}`,
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  handler: (input, { repos }) =>
    repos.transaction(() => {
      const session = requireActiveSession(
        repos,
        input.session_id,
        'Evaluations can only be saved while the session is active, before end_session',
      );
      if (repos.evaluations.countBySession(session.id) > 0) {
        throw new ToolError(
          'CONFLICT',
          `Session ${session.id} already has saved evaluations`,
          'Do not call save_evaluation again for this session; call end_session',
        );
      }

      for (const [index, evaluation] of input.evaluations.entries()) {
        if (repos.turns.findById(evaluation.turn_id)?.session_id !== session.id) {
          throw new ToolError(
            'VALIDATION',
            `evaluations.${index}.turn_id: turn ${evaluation.turn_id} is not a turn of session ${session.id}`,
            'Use the turn_id values save_turn returned for this session and send the whole batch again; nothing was saved',
          );
        }
        repos.evaluations.insert({
          turnId: evaluation.turn_id,
          issues: evaluation.issues,
          strengths: evaluation.strengths,
          strongerAnswer: evaluation.stronger_answer,
          fillerWords: evaluation.filler_words,
        });
      }
      return {
        saved: input.evaluations.length,
        unevaluated_turn_ids: repos.evaluations.unevaluatedTurnIds(session.id),
      };
    }),
});
