import { useEffect, useState } from 'react'

import { useSession } from '@/shared/session'

import { checkSession } from '../check-session'
import { useClerkStart } from './use-clerk-start'

/** How long the check goes on before the opening says the connection is slow. */
const SLOW_AFTER_MS = 5_000

/**
 * Where the check of the saved Session stands: `checking`, `slow` (still checking after 5 s),
 * `offline` (the network failed) or `answered` (nothing left to wait for).
 */
export type OpeningCheck = 'checking' | 'slow' | 'offline' | 'answered'

/**
 * The cold start's check of a saved Live session, once Clerk has loaded: without it the request
 * would go out with no one signed in. No saved Session, or Demo mode, has nothing to check. A
 * refusal ends the Session by itself, even after the app was opened without waiting for the answer.
 */
export function useOpeningCheck() {
  const hydrated = useSession((state) => state.hydrated)
  const live = useSession((state) => state.session?.live === true)
  const clerkStart = useClerkStart()
  const clerkLoaded = clerkStart !== 'loading'
  const [attempt, setAttempt] = useState(0)
  const [check, setCheck] = useState<OpeningCheck>('checking')
  const [clerkStarted, setClerkStarted] = useState(false)
  if (clerkLoaded && !clerkStarted) {
    setClerkStarted(true)
    // Clerk already found no connection: no waiting for the check, which goes on behind. Once the
    // opening said "slow", that is only Clerk giving up on a slow network: the check decides.
    if (clerkStart === 'offline' && check === 'checking') setCheck('offline')
  }
  // Decided once, by what was stored: a sign-in later on has already asked the API.
  const [hasLiveSession, setHasLiveSession] = useState<boolean | null>(null)
  if (hydrated && hasLiveSession === null) setHasLiveSession(live)

  useEffect(() => {
    if (!hasLiveSession || !clerkLoaded) return
    let replaced = false
    checkSession().then((result) => {
      // Whatever answers settles it; only the current attempt can say there is no connection.
      if (result === 'answered' || !replaced) setCheck(result)
    })
    return () => {
      replaced = true
    }
  }, [hasLiveSession, clerkLoaded, attempt])

  useEffect(() => {
    if (!hasLiveSession) return
    const timer = setTimeout(
      () => setCheck((current) => (current === 'checking' ? 'slow' : current)),
      SLOW_AFTER_MS,
    )
    return () => clearTimeout(timer)
  }, [hasLiveSession, attempt])

  const retry = () => {
    setCheck('checking')
    setAttempt((current) => current + 1)
  }

  return { check: hasLiveSession === false ? ('answered' as const) : check, retry }
}
