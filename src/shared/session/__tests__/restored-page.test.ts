import { deviceCacheStorage } from '@/shared/lib/cache-storage.web'
import { clearCacheOnSignOut, createQueryClient } from '@/shared/lib/query-client'
import { keepLastReads } from '@/shared/lib/query-persistence'
import { endIdentityWithSession, useSession, type Session } from '@/shared/session'

import { reloadRestoredPage } from '../restored-page.web'

// The tests run as native: this is the little of a browser the page needs. `localStorage` is what
// the documents of a tab share.
jest.mock('../secure-storage', () => {
  const kept = new Map<string, string>()
  const page = new EventTarget()
  Object.assign(globalThis, {
    addEventListener: page.addEventListener.bind(page),
    removeEventListener: page.removeEventListener.bind(page),
    dispatchEvent: page.dispatchEvent.bind(page),
    document: { documentElement: { style: { opacity: '' } } },
    localStorage: {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => kept.set(key, value),
      removeItem: (key: string) => kept.delete(key),
    },
  })
  return jest.requireActual('../secure-storage.web')
})

const sessionOf = (id: string, userId: number): Session => ({
  id,
  live: true,
  user: {
    id: userId,
    name: 'Bruno Reis',
    email: 'bruno@local.test',
    phone: '+5527999990002',
    isSuperAdmin: false,
    memberships: [],
  },
})
const bruno = sessionOf('sess_bruno', 2)
const lu = sessionOf('sess_lu', 3)

/** The browser freezes the page when it is left, and brings it back on "voltar". */
const transition = (type: 'pagehide' | 'pageshow', persisted = true) =>
  window.dispatchEvent(Object.assign(new Event(type), { persisted }))

/** Another document of the tab changes the stored Session; this page's memory doesn't notice. */
const storeElsewhere = (session: Session | null) =>
  localStorage.setItem('session', JSON.stringify({ state: { session }, version: 0 }))

const stored = () => JSON.parse(localStorage.getItem('session')!).state.session
const hidden = () => document.documentElement.style.opacity === '0'

const reload = jest.fn()
const stopWriting = jest.fn()
const { storage } = useSession.persist.getOptions()
let stop: () => void

beforeEach(() => {
  jest.clearAllMocks()
  useSession.persist.setOptions({ storage })
  useSession.setState({ session: bruno })
  stop = reloadRestoredPage(stopWriting, reload)
})

afterEach(() => {
  stop()
  document.documentElement.style.opacity = ''
})

describe('a page the browser brings back whole on "voltar"', () => {
  it.each([
    ['the account signed out', null],
    ['another account signed in', lu],
  ])('reloads, without showing itself, when %s meanwhile', (_, now) => {
    transition('pagehide')
    expect(hidden()).toBe(true)
    storeElsewhere(now)

    transition('pageshow')

    expect(reload).toHaveBeenCalledTimes(1)
    expect(stopWriting).toHaveBeenCalledTimes(1)
    expect(hidden()).toBe(true)
  })

  it('never ends the Session of who signed in later, while it reloads', () => {
    transition('pagehide')
    storeElsewhere(lu)
    transition('pageshow')

    // A late request of the old page is refused by the API.
    useSession.getState().expire('sess_bruno', 'UNAUTHENTICATED')

    expect(stored()).toEqual(lu)
  })

  it('shows itself again, as it was, when the Session is still the same', () => {
    transition('pagehide')
    transition('pageshow')

    expect(hidden()).toBe(false)
    expect(reload).not.toHaveBeenCalled()
    expect(stopWriting).not.toHaveBeenCalled()
  })

  it('reloads a signed-out page when someone signed in meanwhile', () => {
    useSession.setState({ session: null })
    transition('pagehide')
    expect(hidden()).toBe(false)
    storeElsewhere(lu)

    transition('pageshow')

    expect(reload).toHaveBeenCalledTimes(1)
  })
})

describe('what the old page still does while it reloads', () => {
  const signOut = jest.fn(async () => {})
  const reads = () => localStorage.getItem('last-reads')

  it.each([
    ['its reads were being kept', true],
    ['its reads were still being restored', false],
  ])(
    'touches neither the reads nor the Clerk session of who signed in later, if %s',
    async (_, wait) => {
      localStorage.removeItem('last-reads')
      stop()
      const client = createQueryClient()
      const stopClearing = clearCacheOnSignOut(client)
      const lastReads = keepLastReads(client, deviceCacheStorage)
      const stopEndingIdentity = endIdentityWithSession({
        getToken: async () => null,
        sessionId: async () => null,
        email: async () => null,
        signOut,
      })
      stop = reloadRestoredPage(() => {
        lastReads.stop()
        stopEndingIdentity()
      }, reload)
      if (wait) await lastReads.restored
      client.setQueryData(['events', 2], { name: 'Turnê Minas' })
      transition('pagehide')
      storeElsewhere(lu)
      localStorage.setItem('last-reads', 'as da Lu')

      transition('pageshow')
      await lastReads.restored
      useSession.getState().expire('sess_bruno', 'UNAUTHENTICATED')

      expect(client.getQueryData(['events', 2])).toBeUndefined()
      expect(reads()).toBe('as da Lu')
      expect(signOut).not.toHaveBeenCalled()
      stopClearing()
    },
  )
})

it('leaves an ordinary page load alone', () => {
  storeElsewhere(null)
  transition('pageshow', false)

  expect(reload).not.toHaveBeenCalled()
})
