import { ApiError } from '@/shared/lib/api-error'
import { expireSession, isSessionEndReason, useSession } from '@/shared/session'

import { authRepository } from './api'

/**
 * How a check of the saved Session ended: `answered` when it is settled (the Session is confirmed,
 * refused and so ended, or kept because the API failed in some other way), `offline` when the
 * network gave no answer.
 */
export type SessionCheck = 'answered' | 'offline'

/**
 * Refreshes a saved Live session's User from `GET /me`. A refused Session (Clerk no longer has it,
 * or the User was deactivated) ends with its reason; `NETWORK` or any other error keeps it
 * silently.
 */
export async function checkSession(repository = authRepository): Promise<SessionCheck> {
  const session = useSession.getState().session
  if (!session?.live) return 'answered'
  try {
    useSession.getState().updateUser(session.id, await repository.me())
  } catch (error) {
    // Over HTTP the client already expired it; the mock (`auth` not live yet) has no client.
    if (error instanceof ApiError && isSessionEndReason(error.code)) {
      expireSession(session.id, error.code)
    }
    // Anything else keeps it: the app stays usable offline, and the next request tells the truth.
    if (error instanceof ApiError && error.code === 'NETWORK') return 'offline'
  }
  return 'answered'
}
