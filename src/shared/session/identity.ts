import { getClerkInstance } from '@clerk/expo'
import { Platform } from 'react-native'

/**
 * Who the person is to Clerk (events-api ADR-0020), seen from outside React: the HTTP client asks
 * it for the token on every request, and the app's Session ends it when it ends. Every read waits
 * for Clerk to load: at cold start the stored session is not there yet.
 */
export interface Identity {
  /**
   * The Clerk session's current token, or null when signed out of Clerk. Throws when Clerk cannot
   * tell (no connection): a request without a token would end the app's Session for nothing.
   */
  getToken(): Promise<string | null>
  /**
   * The id of the Clerk session on this device, or null: the signed-in one, or one that an offline
   * sign-out could not end, which would get in the way of the next sign-in.
   */
  sessionId(): Promise<string | null>
  /** The signed-in Clerk user's verified email, as the API's AuthVerifier reads it. */
  email(): Promise<string | null>
  signOut(): Promise<void>
}

type Clerk = ReturnType<typeof getClerkInstance>

/** Resolves once Clerk has loaded, or failed to (offline): never hangs a request. */
function whenLoaded(clerk: Clerk): Promise<void> {
  if (clerk.loaded) return Promise.resolve()
  return new Promise((resolve) => {
    const handler = (status: string) => {
      if (status === 'loading') return
      clerk.off('status', handler)
      resolve()
    }
    clerk.on('status', handler, { notify: true })
  })
}

/** The Clerk instance `<ClerkProvider>` created, once it has loaded. */
async function loadedClerk(): Promise<Clerk> {
  const clerk = getClerkInstance()
  await whenLoaded(clerk)
  return clerk
}

type Client = NonNullable<Clerk['client']>

/** A network that swallows requests must not hold a call forever. */
const REACH_TIMEOUT_MS = 10_000

/** Calls this close together (a screen's reads) share one trip to Clerk's server. */
const SHARED_FOR_MS = 1_000

/**
 * Runs `work` once for the calls made together. A later one starts its own instead of waiting for
 * a trip that may be stuck: the connection can be back by then ("Tentar de novo").
 */
function shared(work: (clerk: Clerk) => Promise<unknown>) {
  let current: { clerk: Clerk; startedAt: number; trip: Promise<unknown> } | null = null
  return (clerk: Clerk) => {
    if (current?.clerk === clerk) {
      const age = Date.now() - current.startedAt
      // Negative when the device's clock was set back: not to be joined for that long.
      if (age >= 0 && age < SHARED_FOR_MS) return current.trip
    }
    const started = { clerk, startedAt: Date.now(), trip: withTimeout(work(clerk)) }
    current = started
    const done = () => {
      if (current === started) current = null
    }
    started.trip.then(done, done)
    return started.trip
  }
}

class ClerkTimeout extends Error {
  message = 'Clerk took too long'
}

function withTimeout<T>(work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new ClerkTimeout()), REACH_TIMEOUT_MS)
    work.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

/**
 * Loads Clerk again after it failed to (`error`: its server refused, as with too many requests).
 * It never retries by itself. The options are the ones `<ClerkProvider>` gives it on a phone.
 */
const loadAgain = shared((clerk) =>
  clerk.load(
    Platform.OS === 'web'
      ? undefined
      : {
          standardBrowser: false,
          experimental: { rethrowOfflineNetworkErrors: true, runtimeEnvironment: 'headless' },
        },
  ),
)

const confirmedClients = new WeakSet<Client>()

/** Asks Clerk's server for its sessions, and makes the current one what it says. */
const confirm = shared(async (clerk) => {
  const client = clerk.client
  if (!client) throw new Error('Clerk has no client yet')
  let before = clerk.session?.id
  await client.reload()
  // Someone signed in or out meanwhile: the answer is about before that, and Clerk already took its
  // sessions from it, so "Sair" would find none to end. Asks again; if that fails, the next call does.
  while (clerk.session?.id !== before) {
    confirmedClients.delete(client)
    before = clerk.session?.id
    await client.reload()
  }
  const sessions = client.signedInSessions
  if (!sessions.some(({ id }) => id === clerk.session?.id)) {
    const current = sessions.find(({ id }) => id === client.lastActiveSessionId) ?? sessions[0]
    // None left: the cached session was refused.
    if (current || clerk.session) await clerk.setActive({ session: current?.id ?? null })
  }
  // Only now: until the session is the current one, another call would take it for signed out.
  confirmedClients.add(client)
})

/**
 * Makes sure what Clerk says came from its server, and throws while it cannot. After a start from
 * the offline cache (`degraded`, a status Clerk never leaves) it only has what was cached: nothing
 * at all if it had cached nothing yet. Clerk recovers its sessions by itself but, having started
 * with none, makes none of them the current one: `confirm` does.
 */
async function reached(clerk: Clerk) {
  if (!clerk.loaded) await loadAgain(clerk)
  const { client } = clerk
  if (clerk.status === 'degraded' && !(client && confirmedClients.has(client))) await confirm(clerk)
}

async function getToken(): Promise<string | null> {
  const clerk = await loadedClerk()
  await reached(clerk)
  if (!clerk.session) return null
  try {
    // Clerk retries a renewal for minutes: past the limit it is a failure, never "signed out".
    return await withTimeout(clerk.session.getToken())
  } catch (error) {
    if (error instanceof ClerkTimeout) throw error
    // Refused by Clerk's server, which then drops the session: signed out, not offline.
    if (!clerk.session) return null
    throw error
  }
}

async function sessionId(): Promise<string | null> {
  const clerk = await loadedClerk()
  // Unreachable, it answers with what it has: whoever signs in next finds out there.
  await reached(clerk).catch(() => {})
  return clerk.session?.id ?? clerk.client?.signedInSessions[0]?.id ?? null
}

/** The Identity behind `<ClerkProvider>`. */
export const clerkIdentity: Identity = {
  getToken,
  sessionId,
  email: async () => (await loadedClerk()).user?.primaryEmailAddress?.emailAddress ?? null,
  signOut: () => getClerkInstance().signOut(),
}
