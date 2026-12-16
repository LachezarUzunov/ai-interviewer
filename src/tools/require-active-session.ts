import { ToolError } from '../domain/errors.js';
import type { Repositories, Session } from '../repository/index.js';

/** Returns the session, or throws NOT_FOUND if it does not exist and INVALID_STATE (with the given hint) if it is not active. */
export function requireActiveSession(repos: Repositories, sessionId: number, notActiveHint: string): Session {
  const session = repos.sessions.findById(sessionId);
  if (!session) throw new ToolError('NOT_FOUND', `Session ${sessionId} does not exist`, 'Call start_session first');
  if (session.status !== 'active') {
    throw new ToolError('INVALID_STATE', `Session ${session.id} is ${session.status}, not active`, notActiveHint);
  }
  return session;
}
