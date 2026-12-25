import type { Identity } from '..'

/**
 * The real `@clerk/expo`, with only the network and the device's storage faked: its offline cache
 * is experimental and the version floats (`^`), so this fails if the cache, the `degraded` status
 * or what `clerkIdentity` builds on them goes away or changes. It does not cover the keychain, the
 * native networking or Clerk's own server: docs/spec.md says what to try on a phone.
 */
jest.unmock('@clerk/expo')
jest.mock('@clerk/expo/resource-cache', () => ({ resourceCache: () => mockStorage }))
jest.mock('@clerk/expo/token-cache', () => ({
  tokenCache: { getToken: mockStorage.get, saveToken: mockStorage.set },
}))
jest.mock('@/shared/lib/clerk-key', () => ({
  CLERK_PUBLISHABLE_KEY: `pk_test_${btoa('clerk.example.com$')}`,
}))

const base64url = (value: object) =>
  btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')

const seconds = () => Math.floor(Date.now() / 1000)

/** A session token as Clerk issues it: good for 60 s. */
const jwt = () =>
  [
    base64url({ alg: 'RS256', typ: 'JWT', kid: 'key_1' }),
    base64url({ sub: 'user_1', sid: server.sessionId, iat: seconds(), exp: seconds() + 60 }),
    'signature',
  ].join('.')

const session = () => ({
  object: 'session',
  id: server.sessionId,
  status: 'active',
  expire_at: Date.now() + 6e8,
  abandon_at: Date.now() + 9e8,
  last_active_at: Date.now(),
  last_active_token: { object: 'token', jwt: jwt() },
  last_active_organization_id: null,
  actor: null,
  user: { object: 'user', id: 'user_1', email_addresses: [], organization_memberships: [] },
  public_user_data: { identifier: 'bruno@vocallivre.test' },
  created_at: Date.now(),
  updated_at: Date.now(),
})

/** Clerk's server, as far as the SDK needs it to start, keep a session and issue tokens. */
type Network = 'up' | 'down' | 'hanging'
const server = {
  network: 'up' as Network,
  busy: false,
  hasSession: true,
  sessionId: 'sess_1',
  /** What making a session the current one runs into. */
  touch: 'ok' as 'ok' | 'slow' | 'fails',
  /** While set, what was already answered waits here to be delivered. */
  held: null as (() => void)[] | null,
}

async function clerkServer(input: string | URL | Request, init?: RequestInit) {
  const answered = await clerkAnswer(input, init)
  const { held } = server
  if (held) await new Promise<void>((resolve) => held.push(resolve))
  return answered
}

async function clerkAnswer(input: string | URL | Request, init?: RequestInit) {
  if (server.network === 'hanging') return new Promise<Response>(() => {})
  if (server.network === 'down') throw new TypeError('Network request failed')
  const { pathname } = new URL(String(input))
  const client = () => ({
    object: 'client',
    id: 'client_1',
    sessions: server.hasSession ? [session()] : [],
    sign_in: null,
    sign_up: null,
    last_active_session_id: server.hasSession ? server.sessionId : null,
    created_at: Date.now(),
    updated_at: Date.now(),
  })
  const json = (body: object, status = 200) =>
    ({ ok: status < 400, status, headers: new Headers(), json: async () => body }) as Response
  if (server.busy) return json({ errors: [{ code: 'too_many_requests', message: 'Busy' }] }, 429)
  if (pathname.endsWith('/environment')) {
    return json({
      object: 'environment',
      id: 'env_1',
      auth_config: { object: 'auth_config', id: 'aconf_1', single_session_mode: true },
      display_config: {
        object: 'display_config',
        id: 'display_config_1',
        instance_environment_type: 'development',
      },
      user_settings: { attributes: {}, social: {}, sign_in: {}, sign_up: {} },
      organization_settings: { enabled: false },
    })
  }
  if (pathname.endsWith('/tokens')) {
    return server.hasSession
      ? json({ object: 'token', jwt: jwt() })
      : json({ errors: [{ code: 'authentication_invalid', message: 'Signed out' }] }, 401)
  }
  if (pathname.endsWith('/sessions') && isDelete(input, init)) {
    server.hasSession = false
    return json({ response: client(), client: null })
  }
  if (pathname.endsWith('/client')) return json({ response: client(), client: null })
  if (pathname.endsWith('/touch')) {
    if (server.touch === 'fails') throw new TypeError('Network request failed')
    if (server.touch === 'slow') await new Promise((resolve) => setTimeout(resolve, 4_000))
  }
  return json({ response: session(), client: client() })
}

/** The SDK sends every write as a POST that names its method. */
const isDelete = (input: string | URL | Request, init?: RequestInit) =>
  init?.method === 'DELETE' || new URL(String(input)).searchParams.get('_method') === 'DELETE'

/** The device's storage, kept from one launch of the app to the next. */
const stored = new Map<string, string>()
const mockStorage = {
  get: async (key: string) => stored.get(key) ?? null,
  set: async (key: string, value: string) => void stored.set(key, value),
}

const later = (ms: number) => jest.advanceTimersByTimeAsync(ms)

/** Waits for an answer that Clerk retries on its own clock. */
async function answer<T>(promise: Promise<T>) {
  const settled = promise.then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  )
  await later(15_000)
  return settled
}

// React Native has none; Node's would keep Jest from exiting.
Reflect.deleteProperty(globalThis, 'BroadcastChannel')

/** The app's modules and the SDK's, from scratch. */
function loadModules() {
  jest.resetModules()
  /* eslint-disable @typescript-eslint/no-require-imports */
  return {
    ...(require('react') as typeof import('react')),
    ...(require('test-renderer') as typeof import('test-renderer')),
    ...(require('@clerk/expo') as typeof import('@clerk/expo')),
    ...(require('../with-clerk') as typeof import('../with-clerk')),
    ...(require('../identity') as { clerkIdentity: Identity }),
  }
  /* eslint-enable @typescript-eslint/no-require-imports */
}

// Compiling all this takes seconds when Jest's cache is empty (CI): here, not in the first test's
// time. Expo's `fetch` and the `Modal` Clerk's provider renders only load when first read.
loadModules()
void globalThis.fetch
// eslint-disable-next-line @typescript-eslint/no-require-imports
void (require('react-native') as typeof import('react-native')).Modal

let close = async () => {}

/** Opens the app: the SDK starts from nothing but what is stored, under the app's provider. */
async function launch() {
  const { act, createRoot, getClerkInstance, useClerk, WithClerk, clerkIdentity } = loadModules()
  // Only now: loading the modules again installs Expo's own `fetch` over it.
  jest.spyOn(globalThis, 'fetch').mockImplementation(clerkServer)
  const seen = { status: '' }
  function Status() {
    seen.status = useClerk().status
    return null
  }
  const root = createRoot()
  await act(async () => {
    root.render(
      <WithClerk>
        <Status />
      </WithClerk>,
    )
  })
  await act(() => later(1_000))
  close = async () => {
    await act(async () => root.unmount())
    jest.clearAllTimers()
  }
  return { status: () => seen.status, clerk: getClerkInstance(), identity: clerkIdentity }
}

/** Opens on a network that hangs: Clerk gives up on it after a while and uses its cache. */
async function launchUntilDegraded() {
  const app = await launch()
  for (let i = 0; i < 30 && app.status() !== 'degraded'; i++) await later(1_000)
  expect(app.status()).toBe('degraded')
  return app
}

/** The last launch had a connection and a session; since then its token has expired. */
async function usedBefore() {
  const { status } = await launch()
  expect(status()).toBe('ready')
  await close()
  await later(120_000)
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(console, 'warn').mockImplementation(() => {})
  stored.clear()
  Object.assign(server, {
    network: 'up',
    busy: false,
    hasSession: true,
    sessionId: 'sess_1',
    touch: 'ok',
    held: null,
  })
})

afterEach(async () => {
  await close()
  jest.restoreAllMocks()
  jest.useRealTimers()
})

it('opens with no connection as `degraded`, with the session of the last launch', async () => {
  await usedBefore()
  server.network = 'down'

  const { status, clerk } = await launch()

  expect(status()).toBe('degraded')
  expect(clerk.session?.id).toBe('sess_1')
})

it('opens with no connection and nothing cached as `degraded`, with no session', async () => {
  server.network = 'down'

  const { status, clerk } = await launch()

  expect(status()).toBe('degraded')
  expect(clerk.session).toBeFalsy()
})

describe.each([
  ['the last launch cached', usedBefore],
  ['nothing cached', async () => {}],
])('after opening with no connection, with %s', (_, before) => {
  beforeEach(async () => {
    await before()
    server.network = 'down'
  })

  it('never answers "no token" offline, and answers one once the connection is back', async () => {
    const { identity } = await launch()
    expect(await answer(identity.getToken())).toHaveProperty('error')

    server.network = 'up'

    expect(await answer(identity.getToken())).toEqual({ value: expect.stringMatching(/\w+\.\w+/) })
    expect(await answer(identity.sessionId())).toEqual({ value: 'sess_1' })
  })

  it('has no token once the server is reached and no longer has the session', async () => {
    const { identity } = await launch()
    Object.assign(server, { network: 'up', hasSession: false })

    expect(await answer(identity.getToken())).toEqual({ value: null })
  })

  it('finds the session an offline sign-out left behind, and ends it', async () => {
    const { identity } = await launch()
    await answer(identity.signOut())
    server.network = 'up'
    expect(await answer(identity.sessionId())).toEqual({ value: 'sess_1' })

    await answer(identity.signOut())

    expect(server.hasSession).toBe(false)
  })
})

it('a later call does not wait for one the network left hanging', async () => {
  await usedBefore()
  server.network = 'hanging'
  const { identity } = await launchUntilDegraded()
  const stuck = identity.getToken().catch(() => {})
  await later(5_000)
  server.network = 'up'

  const token = identity.getToken()
  let value: string | null = null
  token.then((got) => (value = got))
  await later(500)

  expect(value).toMatch(/\w+\.\w+/)
  await answer(stuck)
})

describe('while the session recovered from an empty cache is being made the current one', () => {
  const aToken = { value: expect.stringMatching(/\w+\.\w+/) }

  it('a later call does not take it for signed out', async () => {
    server.network = 'down'
    const { identity } = await launch()
    Object.assign(server, { network: 'up', touch: 'slow' })

    const first = identity.getToken()
    await later(1_500)
    const second = identity.getToken()

    expect(await answer(Promise.all([first, second]))).toEqual({
      value: [aToken.value, aToken.value],
    })
  })

  it('a failure is not taken for signed out by the calls after it', async () => {
    server.network = 'down'
    const { identity } = await launch()
    Object.assign(server, { network: 'up', touch: 'fails' })

    expect(await answer(identity.getToken())).toHaveProperty('error')
    expect(await answer(identity.getToken())).toHaveProperty('error')

    server.touch = 'ok'
    expect(await answer(identity.getToken())).toEqual(aToken)
  })
})

describe('an answer that comes after someone signed in', () => {
  /** Asks for a token and leaves the answer, "no session", on its way. */
  async function launchWithLateAnswer() {
    server.network = 'down'
    const app = await launch()
    const held: (() => void)[] = []
    Object.assign(server, { network: 'up', hasSession: false, held })
    app.identity.getToken().catch(() => {})
    await later(100)
    // Only that one: Clerk's own retries go through.
    server.held = null
    expect(held).toHaveLength(1)
    await later(11_000)
    return { ...app, deliver: held[0] }
  }

  async function signIn(clerk: Awaited<ReturnType<typeof launch>>['clerk'], sessionId = 'sess_1') {
    Object.assign(server, { hasSession: true, sessionId })
    await clerk.client!.signIn.create({ identifier: 'bruno@vocallivre.test', password: 'x' })
    await clerk.setActive({ session: sessionId })
  }

  it.each([
    ['Clerk was reached before', true],
    ['nothing had reached Clerk yet', false],
  ])('does not sign them out: %s', async (_, reachedBefore) => {
    const { clerk, identity, deliver } = await launchWithLateAnswer()
    if (reachedBefore) expect(await answer(identity.getToken())).toEqual({ value: null })
    await answer(signIn(clerk))
    expect(clerk.session?.id).toBe('sess_1')

    deliver()
    await later(5_000)

    expect(clerk.session?.id).toBe('sess_1')
    expect(await answer(identity.getToken())).toEqual({
      value: expect.stringMatching(/\w+\.\w+/),
    })
    expect(await answer(identity.sessionId())).toEqual({ value: 'sess_1' })
  })

  it.each<[string, Network]>([
    ['with a connection', 'up'],
    ['with the connection lost as it came, and back later', 'down'],
  ])('does not keep them from signing out of Clerk: %s', async (_, network) => {
    const { clerk, identity, deliver } = await launchWithLateAnswer()
    expect(await answer(identity.getToken())).toEqual({ value: null })
    await answer(signIn(clerk))
    server.network = network
    deliver()
    await later(5_000)
    if (network === 'down') {
      server.network = 'up'
      await answer(identity.getToken())
    }

    await answer(identity.signOut())

    expect(server.hasSession).toBe(false)
    expect(clerk.session).toBeFalsy()
  })

  it('does not sign them out when they sign in once more while it asks again', async () => {
    const { clerk, identity, deliver } = await launchWithLateAnswer()
    await answer(signIn(clerk))
    // That session ends elsewhere, so the second answer is "no session" too.
    const heldAgain: (() => void)[] = []
    Object.assign(server, { hasSession: false, held: heldAgain })
    deliver()
    await later(100)
    server.held = null
    expect(heldAgain).toHaveLength(1)
    await answer(signIn(clerk, 'sess_2'))
    expect(clerk.session?.id).toBe('sess_2')

    heldAgain[0]()
    await later(5_000)

    expect(clerk.session?.id).toBe('sess_2')
    expect(await answer(identity.getToken())).toEqual({
      value: expect.stringMatching(/\w+\.\w+/),
    })
    expect(await answer(identity.sessionId())).toEqual({ value: 'sess_2' })
  })
})

it.each<Network>(['down', 'hanging'])(
  'fails within 10 s when only the renewal of the token cannot get through: %s',
  async (network) => {
    const { identity } = await launch()
    expect(await answer(identity.getToken())).toHaveProperty('value')
    // Cut first: with a connection Clerk renews it on its own.
    server.network = network
    await later(120_000)

    let outcome = 'waiting'
    identity.getToken().then(
      (value) => (outcome = `answered ${value}`),
      () => (outcome = 'failed'),
    )
    await later(10_000)

    expect(outcome).toBe('failed')
    server.network = 'up'
    expect(await answer(identity.getToken())).toEqual({
      value: expect.stringMatching(/\w+\.\w+/),
    })
  },
)

it('loads again after failing to, and until then never answers "no token"', async () => {
  await usedBefore()
  server.busy = true
  const { status, identity } = await launch()
  await later(20_000)
  expect(status()).toBe('error')
  expect(await answer(identity.getToken())).toHaveProperty('error')

  server.busy = false

  expect(await answer(identity.getToken())).toEqual({ value: expect.stringMatching(/\w+\.\w+/) })
})

it('finds the session left by an offline sign-out in a launch that had a connection', async () => {
  const { identity } = await launch()
  server.network = 'down'
  await answer(identity.signOut())
  server.network = 'up'

  expect(await answer(identity.sessionId())).toEqual({ value: 'sess_1' })
})

it('loads again with the options the provider gave it', async () => {
  await usedBefore()
  server.busy = true
  const { clerk, identity } = await launch()
  await later(20_000)
  const asProvided = clerk.__internal_getOption?.('experimental')
  server.busy = false

  expect(await answer(identity.getToken())).toHaveProperty('value')

  expect(asProvided).toMatchObject({ rethrowOfflineNetworkErrors: true })
  expect(clerk.__internal_getOption?.('experimental')).toEqual(asProvided)
})
