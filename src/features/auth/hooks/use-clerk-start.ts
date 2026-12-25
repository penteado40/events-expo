import { useClerk } from '@clerk/expo'

import { CLERK_PUBLISHABLE_KEY } from '@/shared/lib/clerk-key'

/**
 * How Clerk started: `loading` until it can answer (on the web there is no Clerk instance at all
 * before that), `offline` when it had no connection and opened from its offline cache, `loaded`
 * otherwise, even if it failed. It is about the start only: Clerk stays `degraded` after the
 * connection is back, so what holds now is up to the Identity.
 */
export type ClerkStart = 'loading' | 'offline' | 'loaded'

const STARTS: Record<ReturnType<typeof useClerk>['status'], ClerkStart> = {
  loading: 'loading',
  degraded: 'offline',
  ready: 'loaded',
  error: 'loaded',
}

export const useClerkStart: () => ClerkStart =
  // A development build without the key has no `<ClerkProvider>`: nothing to wait for.
  CLERK_PUBLISHABLE_KEY === null ? () => 'loaded' : () => STARTS[useClerk().status]
