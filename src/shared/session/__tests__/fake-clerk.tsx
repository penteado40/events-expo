import { useSyncExternalStore, type ReactNode } from 'react'

/** The code the fake "emails" for client trust and password reset. */
export const FAKE_CODE = '424242'

/** The token the fake Clerk issues for an email, as the fake API's verifier reads it back. */
export const fakeTokenFor = (email: string) => `clerk:${email}`

type ClerkErrorLike = { code: string; message: string; errors: { code: string; message: string }[] }

const clerkError = (code: string, message = code): ClerkErrorLike => ({
  code,
  message,
  errors: [{ code, message }],
})

type SignUpStatus = 'abandoned' | 'missing_requirements' | 'complete'

type SignInStatus =
  | 'needs_identifier'
  | 'needs_first_factor'
  | 'needs_client_trust'
  | 'needs_second_factor'
  | 'needs_new_password'
  | 'complete'

/**
 * A stand-in for Clerk in tests: invitations whose ticket signs up their email, accounts with a
 * password, an optional email-code step for an untrusted device, Google/Apple answering with a
 * chosen email, and the session it ends up in. Only the slice of `@clerk/expo` the app uses.
 */
export function createFakeClerk() {
  const accounts = new Map<string, string>()
  /** Clerk invitations by ticket: the invited email, until accepted or revoked. */
  const invitations = new Map<string, { email: string; state: 'pending' | 'revoked' }>()
  let sessionCount = 0
  let pendingEmail: string | null = null
  let statusHandlers: ((status: string) => void)[] = []
  /** What the token cache restores once Clerk finishes loading. */
  let restoring: Pick<typeof clerk, 'session' | 'user'> | null = null

  const clerk = {
    loaded: true,
    /** `degraded` once opened from the offline cache; as in the SDK, it never leaves it. */
    status: 'ready' as 'ready' | 'degraded',
    /** The sessions Clerk knows of, behind `openOffline`. */
    client: createClient(),
    session: null as { id: string; getToken: () => Promise<string | null> } | null,
    user: null as { primaryEmailAddress: { emailAddress: string } } | null,
    /** When true, a correct password still asks for the emailed code (Clerk's client trust). */
    requireClientTrust: false,
    /** The account's MFA strategies (`totp`, `phone_code`, `email_code`); empty = MFA off. */
    secondFactors: [] as string[],
    /** The email Google or Apple answers with; null = the person closed the browser. */
    ssoEmail: null as string | null,
    /** Clerk refuses to sign up the SSO email (no open sign-up): back with no session. */
    ssoSignUpRestricted: false,
    signOutCount: 0,
    /** Which Google or Apple flow ran last: Clerk's browser flow, or Apple's native sheet. */
    lastSsoFlow: null as 'browser' | 'native-apple' | null,

    addAccount(email: string, password: string) {
      accounts.set(email, password)
    },
    hasAccount: (email: string) => accounts.has(email),
    /** The events-api's Activation link: a Clerk invitation, as the ticket its link carries. */
    invite(email: string) {
      const ticket = `tkt_${invitations.size + 1}`
      invitations.set(ticket, { email, state: 'pending' })
      return ticket
    },
    revokeInvitation(ticket: string) {
      invitations.get(ticket)!.state = 'revoked'
    },
    /** Starts already signed in, as Clerk's token cache restores it. */
    restore(email: string) {
      activate(email)
    },
    signOut,
    /** Clerk at cold start: not loaded yet, so no session or user until `finishLoading`. */
    startLoading() {
      restoring = { session: clerk.session, user: clerk.user }
      clerk.loaded = false
      clerk.session = null
      clerk.user = null
    },
    finishLoading() {
      Object.assign(clerk, restoring, { loaded: true })
      restoring = null
      statusHandlers.forEach((handler) => handler('ready'))
    },
    /**
     * Opened with no connection, from Clerk's offline cache: `cached` has the session, with an
     * expired token it keeps trying to renew; without it Clerk knows of no session. `revoked` =
     * Clerk's server no longer has that session once reached. `hangs` = the network swallows the
     * requests instead of failing them.
     */
    openOffline({ cached = true, revoked = false, hangs = false } = {}) {
      const kept = { session: clerk.session!, user: clerk.user }
      const { getToken } = kept.session
      let online = false
      const session = {
        id: kept.session.id,
        getToken: async () => {
          if (!online) return new Promise<string | null>(() => {})
          if (!revoked) return getToken()
          throw clerkError('resource_not_found')
        },
      }
      clerk.status = 'degraded'
      clerk.session = cached ? session : null
      clerk.user = cached ? kept.user : null
      clerk.client = createClient(async () => {
        if (!online && hangs) return new Promise(() => {})
        if (!online) throw clerkError('network_error')
        clerk.client.signedInSessions = revoked ? [] : [session]
        clerk.client.lastActiveSessionId = revoked ? null : session.id
      })
      if (cached) clerk.client.signedInSessions = [session]
      clerk.setActive = async ({ session: id }) => {
        const active = id === session.id
        clerk.session = active ? session : null
        clerk.user = active ? kept.user : null
      }
      // Offline, the SDK forgets the session here and swallows the failure to end it for real.
      clerk.signOut = async () => {
        clerk.session = null
        clerk.user = null
        if (online) clerk.client.signedInSessions = []
      }
      return { reachClerk: () => void (online = true) }
    },
    setActive: async (_: { session: string | null }) => {},
    on(_event: 'status', handler: (status: string) => void) {
      if (clerk.loaded) handler('ready')
      else statusHandlers.push(handler)
    },
    off(_event: 'status', handler: (status: string) => void) {
      statusHandlers = statusHandlers.filter((h) => h !== handler)
    },

    signIn: createSignIn(),
    signUp: createSignUp(),
    reset() {
      accounts.clear()
      invitations.clear()
      sessionCount = 0
      pendingEmail = null
      statusHandlers = []
      restoring = null
      clerk.loaded = true
      clerk.status = 'ready'
      clerk.client = createClient()
      clerk.signOut = signOut
      clerk.session = null
      clerk.user = null
      clerk.requireClientTrust = false
      clerk.secondFactors = []
      clerk.ssoEmail = null
      clerk.ssoSignUpRestricted = false
      clerk.signOutCount = 0
      clerk.lastSsoFlow = null
      clerk.signIn = createSignIn()
      clerk.signUp = createSignUp()
    },
  }

  async function signOut() {
    clerk.signOutCount += 1
    clerk.session = null
    clerk.user = null
  }

  function createClient(reload: () => Promise<void> = async () => {}) {
    return {
      signedInSessions: [] as { id: string }[],
      lastActiveSessionId: null as string | null,
      reload,
    }
  }

  function activate(email: string) {
    sessionCount += 1
    const token = fakeTokenFor(email)
    clerk.session = { id: `sess_${sessionCount}`, getToken: async () => token }
    clerk.user = { primaryEmailAddress: { emailAddress: email } }
  }

  /** The Core 3 `SignInFuture` resource, enough of it for the app's flows. */
  function createSignIn() {
    const ok = { error: null }
    const fail = (error: ClerkErrorLike) => ({ error })
    async function verifyCode({ code }: { code: string }) {
      if (code !== FAKE_CODE) return fail(clerkError('form_code_incorrect'))
      signIn.status = 'complete'
      return ok
    }
    const signIn = {
      status: 'needs_identifier' as SignInStatus,
      supportedSecondFactors: [] as { strategy: string }[],
      async password({ emailAddress, password }: { emailAddress: string; password: string }) {
        if (clerk.session) return fail(clerkError('session_exists'))
        if (!accounts.has(emailAddress)) return fail(clerkError('form_identifier_not_found'))
        if (accounts.get(emailAddress) !== password) {
          return fail(clerkError('form_password_incorrect'))
        }
        pendingEmail = emailAddress
        signIn.supportedSecondFactors = clerk.secondFactors.map((strategy) => ({ strategy }))
        signIn.status =
          clerk.secondFactors.length > 0
            ? 'needs_second_factor'
            : clerk.requireClientTrust
              ? 'needs_client_trust'
              : 'complete'
        return ok
      },
      mfa: {
        sendEmailCode: async () => ok,
        sendPhoneCode: async () => ok,
        verifyEmailCode: verifyCode,
        verifyPhoneCode: verifyCode,
        verifyTOTP: verifyCode,
      },
      async create({ identifier }: { identifier: string }) {
        if (clerk.session) return fail(clerkError('session_exists'))
        if (!accounts.has(identifier)) return fail(clerkError('form_identifier_not_found'))
        pendingEmail = identifier
        signIn.status = 'needs_first_factor'
        return ok
      },
      resetPasswordEmailCode: {
        sendCode: async () => ok,
        async verifyCode({ code }: { code: string }) {
          if (code !== FAKE_CODE) return fail(clerkError('form_code_incorrect'))
          signIn.status = 'needs_new_password'
          return ok
        },
        async submitPassword({ password }: { password: string }) {
          if (password.length < 8) return fail(clerkError('form_password_length_too_short'))
          accounts.set(pendingEmail!, password)
          signIn.status = 'complete'
          return ok
        },
      },
      async finalize() {
        if (signIn.status !== 'complete' || !pendingEmail) {
          return fail(clerkError('sign_in_not_complete'))
        }
        activate(pendingEmail)
        return ok
      },
      async reset() {
        signIn.status = 'needs_identifier'
        pendingEmail = null
        return ok
      },
    }
    return signIn
  }

  /** The Core 3 `SignUpFuture` resource, enough of it for accepting an invitation. */
  function createSignUp() {
    const ok = { error: null }
    const fail = (error: ClerkErrorLike) => ({ error })
    let ticketUsed: string | null = null
    const signUp = {
      status: 'abandoned' as SignUpStatus,
      emailAddress: null as string | null,
      missingFields: [] as string[],
      async ticket({ ticket }: { ticket: string }) {
        if (clerk.session) return fail(clerkError('session_exists'))
        const invitation = invitations.get(ticket)
        if (!invitation || invitation.state === 'revoked') {
          return fail(clerkError('ticket_invalid_code'))
        }
        if (accounts.has(invitation.email)) return fail(clerkError('form_identifier_exists'))
        ticketUsed = ticket
        signUp.emailAddress = invitation.email
        signUp.status = 'missing_requirements'
        signUp.missingFields = ['password']
        return ok
      },
      async password({ password }: { password: string }) {
        if (!signUp.emailAddress) return fail(clerkError('form_param_missing'))
        if (password.length < 8) return fail(clerkError('form_password_length_too_short'))
        accounts.set(signUp.emailAddress, password)
        invitations.delete(ticketUsed!)
        signUp.status = 'complete'
        signUp.missingFields = []
        return ok
      },
      async finalize() {
        if (signUp.status !== 'complete') return fail(clerkError('sign_up_not_complete'))
        activate(signUp.emailAddress!)
        return ok
      },
    }
    return signUp
  }

  return clerk
}

export type FakeClerk = ReturnType<typeof createFakeClerk>

/** The one fake behind the mocked `@clerk/expo` (jest.setup.ts); reset before each test. */
export const fakeClerk = createFakeClerk()

/** What `jest.mock('@clerk/expo')` answers with. */
export const fakeClerkModule = {
  getClerkInstance: () => fakeClerk,
  /** The status as React sees it: `loading` until `finishLoading`. */
  useClerk: () => ({
    status: useSyncExternalStore(
      (onChange) => {
        fakeClerk.on('status', onChange)
        return () => fakeClerk.off('status', onChange)
      },
      () => (fakeClerk.loaded ? fakeClerk.status : 'loading'),
    ),
  }),
  useSignIn: () => ({ signIn: fakeClerk.signIn, errors: {}, fetchStatus: 'idle' }),
  useSignUp: () => ({ signUp: fakeClerk.signUp, errors: {}, fetchStatus: 'idle' }),
  useSSO: () => ({
    async startSSOFlow(_params: { strategy: string; redirectUrl?: string }) {
      fakeClerk.lastSsoFlow = 'browser'
      const email = fakeClerk.ssoEmail
      if (email === null) {
        return { createdSessionId: null, authSessionResult: { type: 'cancel' } }
      }
      if (fakeClerk.ssoSignUpRestricted) {
        return { createdSessionId: null, authSessionResult: { type: 'success' } }
      }
      fakeClerk.addAccount(email, `sso-${email}`)
      return {
        createdSessionId: 'sso-pending',
        authSessionResult: null,
        setActive: async () => fakeClerk.restore(email),
      }
    },
  }),
  ClerkProvider: ({ children }: { children: ReactNode }) => children,
}

/** What `jest.mock('@clerk/expo/apple')` answers with: Apple's native sheet (iOS). */
export const fakeClerkAppleModule = {
  useSignInWithApple: () => ({
    async startAppleAuthenticationFlow() {
      fakeClerk.lastSsoFlow = 'native-apple'
      const email = fakeClerk.ssoEmail
      // Apple's ERR_REQUEST_CANCELED comes back as no session.
      if (email === null) return { createdSessionId: null }
      // Clerk in Restricted mode refuses to sign up an email nobody invited.
      if (fakeClerk.ssoSignUpRestricted) throw clerkError('sign_up_mode_restricted')
      fakeClerk.addAccount(email, `sso-${email}`)
      return { createdSessionId: 'sso-pending', setActive: async () => fakeClerk.restore(email) }
    },
  }),
}
