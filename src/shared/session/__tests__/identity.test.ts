import { endIdentityWithSession, useSession, type Identity, type Session } from '..'
import { clerkIdentity } from '../identity'
import { fakeClerk, fakeTokenFor } from './fake-clerk'

const session = (live: boolean): Session => ({
  id: live ? 'sess_1' : 'demo-1',
  live,
  user: {
    id: 2,
    name: 'Bruno Reis',
    email: 'bruno@vocallivre.test',
    phone: '+5527999990002',
    isSuperAdmin: false,
    memberships: [{ groupId: 1, groupName: 'Vocal Livre', role: 'OWNER' }],
  },
})

describe('clerkIdentity', () => {
  it('answers for the signed-in Clerk session', async () => {
    fakeClerk.restore('bruno@vocallivre.test')

    await expect(clerkIdentity.getToken()).resolves.toBe(fakeTokenFor('bruno@vocallivre.test'))
    await expect(clerkIdentity.sessionId()).resolves.toBe('sess_1')
    await expect(clerkIdentity.email()).resolves.toBe('bruno@vocallivre.test')
  })

  it('has no token, session or email when signed out of Clerk', async () => {
    await expect(clerkIdentity.getToken()).resolves.toBeNull()
    await expect(clerkIdentity.sessionId()).resolves.toBeNull()
    await expect(clerkIdentity.email()).resolves.toBeNull()
  })

  it('has no token when Clerk refuses to renew it, and fails when it only could not', async () => {
    fakeClerk.restore('bruno@vocallivre.test')
    const refused = new Error('Signed out')
    fakeClerk.session!.getToken = () => Promise.reject(refused)
    await expect(clerkIdentity.getToken()).rejects.toBe(refused)

    fakeClerk.session!.getToken = async () => {
      fakeClerk.session = null
      throw refused
    }

    await expect(clerkIdentity.getToken()).resolves.toBeNull()
  })

  it('never takes a renewal without an answer for signed out', async () => {
    jest.useFakeTimers()
    fakeClerk.restore('bruno@vocallivre.test')
    fakeClerk.session!.getToken = () => new Promise(() => {})

    const token = expect(clerkIdentity.getToken()).rejects.toThrow('Clerk took too long')
    await jest.advanceTimersByTimeAsync(1_000)
    fakeClerk.session = null
    await jest.advanceTimersByTimeAsync(10_000)

    await token
    jest.useRealTimers()
  })

  it('waits for Clerk to restore the stored session at cold start', async () => {
    fakeClerk.restore('bruno@vocallivre.test')
    fakeClerk.startLoading()

    const email = clerkIdentity.email()
    fakeClerk.finishLoading()

    await expect(email).resolves.toBe('bruno@vocallivre.test')
  })

  describe('opened offline, from the Clerk cache', () => {
    beforeEach(() => fakeClerk.restore('bruno@vocallivre.test'))

    it.each([
      ['the session cached, its token expired', true],
      ['nothing cached', false],
    ])('fails instead of answering "no token" until Clerk is reached: %s', async (_, cached) => {
      const { reachClerk } = fakeClerk.openOffline({ cached })
      await expect(clerkIdentity.getToken()).rejects.toMatchObject({ code: 'network_error' })

      reachClerk()

      await expect(clerkIdentity.getToken()).resolves.toBe(fakeTokenFor('bruno@vocallivre.test'))
      await expect(clerkIdentity.sessionId()).resolves.toBe('sess_1')
    })

    it.each([true, false])(
      'has no token once Clerk is reached and refuses the session (cached: %s)',
      async (cached) => {
        fakeClerk.openOffline({ cached, revoked: true }).reachClerk()

        await expect(clerkIdentity.getToken()).resolves.toBeNull()
      },
    )

    it('gives up on a hanging network, so a later try asks Clerk again', async () => {
      jest.useFakeTimers()
      const { reachClerk } = fakeClerk.openOffline({ hangs: true })
      const stuck = expect(clerkIdentity.getToken()).rejects.toThrow('Clerk took too long')
      await jest.advanceTimersByTimeAsync(10_000)
      await stuck

      reachClerk()

      await expect(clerkIdentity.getToken()).resolves.toBe(fakeTokenFor('bruno@vocallivre.test'))
      jest.useRealTimers()
    })

    it.each([true, false])(
      'still finds the session an offline "Sair" left behind, to clear it (cached: %s)',
      async (cached) => {
        const { reachClerk } = fakeClerk.openOffline({ cached })
        await clerkIdentity.signOut()
        reachClerk()

        await expect(clerkIdentity.sessionId()).resolves.toBe('sess_1')

        await clerkIdentity.signOut()
        await expect(clerkIdentity.sessionId()).resolves.toBeNull()
      },
    )
  })
})

describe('endIdentityWithSession', () => {
  let signOut: jest.Mock
  let unsubscribe: () => void

  beforeEach(() => {
    signOut = jest.fn(async () => {})
    const identity: Identity = {
      getToken: async () => null,
      sessionId: async () => null,
      email: async () => null,
      signOut,
    }
    useSession.setState({ session: null })
    unsubscribe = endIdentityWithSession(identity)
  })

  afterEach(() => unsubscribe())

  it.each([
    ['"Sair"', () => useSession.getState().signOut()],
    ['expiry', () => useSession.getState().expire('sess_1', 'UNAUTHENTICATED')],
  ])('signs out of Clerk when a Live session ends by %s', (_, end) => {
    useSession.setState({ session: session(true) })

    end()

    expect(signOut).toHaveBeenCalledTimes(1)
  })

  it('leaves Clerk alone when Demo mode ends', () => {
    useSession.setState({ session: session(false) })

    useSession.getState().signOut()

    expect(signOut).not.toHaveBeenCalled()
  })

  it('swallows a Clerk sign-out that fails offline', async () => {
    signOut.mockRejectedValue(new Error('Network request failed'))
    useSession.setState({ session: session(true) })

    expect(() => useSession.getState().signOut()).not.toThrow()
    await Promise.resolve()
  })
})
