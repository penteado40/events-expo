import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { Platform, Text } from 'react-native'
import * as Reanimated from 'react-native-reanimated'

import { apiClient, API_URL } from '@/shared/lib/api-client'
import { createFakeApi } from '@/shared/mock-backend/fake-api'
import { fakeClerk } from '@/shared/session/__tests__/fake-clerk'
import { useSession, type Session } from '@/shared/session'

import { AppOpening } from '../components/app-opening'

// The opening waits for Clerk only where there is one: without a key the app runs without it.
jest.mock('@/shared/lib/clerk-key', () => ({ CLERK_PUBLISHABLE_KEY: 'pk_test_fake' }))

/** A Live session kept from the last run, with an old name the API has since changed. */
const saved: Session = {
  id: 'sess_1',
  live: true,
  user: {
    id: 2,
    name: 'Nome Antigo',
    email: 'bruno.reis@example.com',
    phone: '+5527999990002',
    isSuperAdmin: false,
    memberships: [{ groupId: 1, groupName: 'Vocal Livre', role: 'OWNER' }],
  },
}

const api = createFakeApi({ baseUrl: API_URL })
const unreachable = () => Promise.reject(new TypeError('Network request failed'))

let fetchSpy: jest.SpyInstance

/** Does something and lets every request it sets off finish. */
async function settle(action: () => void) {
  await act(async () => action())
  await wait(0)
}

/** Holds the API's answer until the test lets it go. */
function holdApi() {
  const waiting: (() => void)[] = []
  fetchSpy.mockImplementation(async (...args: Parameters<typeof fetch>) => {
    await new Promise<void>((resolve) => waiting.push(resolve))
    return api(...args)
  })
  return { answer: (call = 0) => settle(() => waiting[call]()) }
}

/** What the root layout shows behind the opening: the guards' own rule, in one line. */
function Screens() {
  const session = useSession((state) => state.session)
  return <Text>{session ? `Início de ${session.user.name}` : 'Login'}</Text>
}

const open = ({ ready = true, savedReads = true } = {}) =>
  render(
    <AppOpening ready={ready} hasSavedReads={() => savedReads}>
      <Screens />
    </AppOpening>,
  )

const wait = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms)
    // What the timers set off goes through several promises (Clerk, then the API).
    for (let i = 0; i < 5; i++) await jest.advanceTimersByTimeAsync(0)
  })

/** The icon takes 0.8 s to assemble. */
const assembled = () => wait(800)

beforeEach(() => {
  jest.useFakeTimers()
  useSession.setState({ session: saved, endedBecause: null, hydrated: true })
  fakeClerk.restore(saved.user.email)
  fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(api)
})

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('checking the saved Session', () => {
  it('opens Início with the fresh User once the API confirms it', async () => {
    const { answer } = holdApi()
    await open()
    await assembled()
    expect(screen.queryByText(/Início|Login/)).toBeNull()

    await answer()

    expect(screen.getByText('Início de Bruno Reis')).toBeOnTheScreen()
  })

  it('starts checking only once Clerk has loaded', async () => {
    fakeClerk.startLoading()
    await open()
    await assembled()
    expect(fetchSpy).not.toHaveBeenCalled()

    await settle(() => fakeClerk.finishLoading())

    expect(screen.getByText('Início de Bruno Reis')).toBeOnTheScreen()
  })

  it.each([
    ['Clerk no longer has the session', null, 'UNAUTHENTICATED'],
    ['the User was deactivated', 'carla.dias@example.com', 'USER_DEACTIVATED'],
  ])('goes to the login, never showing Início, when %s', async (_, clerkEmail, reason) => {
    await fakeClerk.signOut()
    if (clerkEmail) fakeClerk.restore(clerkEmail)
    const { answer } = holdApi()
    await open()
    await assembled()
    expect(screen.queryByText(/Início/)).toBeNull()

    await answer()

    expect(screen.getByText('Login')).toBeOnTheScreen()
    expect(useSession.getState().endedBecause).toBe(reason)
  })

  it('keeps the Session and opens Início when the API fails in some other way', async () => {
    fetchSpy.mockImplementation(async () => ({ status: 500, text: async () => 'oops' }))
    await open()
    await assembled()

    expect(screen.getByText('Início de Nome Antigo')).toBeOnTheScreen()
  })

  it('goes to the login without asking the network when there is no saved Session', async () => {
    useSession.setState({ session: null })
    fakeClerk.startLoading()

    await open()
    await assembled()

    expect(screen.getByText('Login')).toBeOnTheScreen()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('opens Demo mode after the animation, with no check', async () => {
    useSession.setState({ session: { ...saved, id: 'demo-2', live: false } })

    await open()
    await assembled()

    expect(screen.getByText('Início de Nome Antigo')).toBeOnTheScreen()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('waits for the fonts and the saved reads even with the Session confirmed', async () => {
    const view = await open({ ready: false })
    await assembled()
    expect(screen.queryByText(/Início/)).toBeNull()

    await view.rerender(
      <AppOpening ready hasSavedReads={() => true}>
        <Screens />
      </AppOpening>,
    )

    expect(screen.getByText('Início de Bruno Reis')).toBeOnTheScreen()
  })

  it('stays open, checking nothing again, when someone signs in later', async () => {
    useSession.setState({ session: null })
    await open()
    await assembled()

    await act(async () => useSession.getState().signIn(saved))
    await wait(6000)

    expect(screen.getByText('Início de Nome Antigo')).toBeOnTheScreen()
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})

describe('the minimum wait', () => {
  it('holds a phone until the icon has assembled once', async () => {
    await open()
    await wait(700)
    expect(screen.queryByText(/Início/)).toBeNull()

    await wait(100)

    expect(screen.getByText(/Início/)).toBeOnTheScreen()
  })

  it('does not exist on the web', async () => {
    jest.replaceProperty(Platform, 'OS', 'web')

    await open()
    await wait(0)

    expect(screen.getByText(/Início/)).toBeOnTheScreen()
  })

  it('does not exist with reduced motion', async () => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true)

    await open()
    await wait(0)

    expect(screen.getByText(/Início/)).toBeOnTheScreen()
  })
})

describe('a slow connection', () => {
  it('says so after 5 s, and an answer after that still opens Início by itself', async () => {
    const { answer } = holdApi()
    await open()
    await wait(4900)
    expect(screen.queryByText('A conexão está lenta')).toBeNull()

    await wait(100)
    expect(screen.getByText('A conexão está lenta')).toBeOnTheScreen()
    expect(
      screen.getByText(
        'Ainda estamos tentando. Se preferir, abra com a última versão salva neste aparelho.',
      ),
    ).toBeOnTheScreen()

    await answer()
    expect(screen.getByText('Início de Bruno Reis')).toBeOnTheScreen()
  })

  it('also counts the time Clerk takes to load, and a late refusal goes to the login', async () => {
    await fakeClerk.signOut()
    fakeClerk.startLoading()
    await open()
    await wait(5000)
    expect(screen.getByText('A conexão está lenta')).toBeOnTheScreen()

    await settle(() => fakeClerk.finishLoading())

    expect(screen.getByText('Login')).toBeOnTheScreen()
  })

  it('offers no saved version when there is none', async () => {
    holdApi()
    await open({ savedReads: false })
    await wait(5000)

    expect(screen.getByText('Ainda estamos tentando.')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Abrir sem conexão' })).toBeNull()
  })

  it('"Tentar de novo" checks again and counts the 5 s from the start', async () => {
    const { answer } = holdApi()
    await open()
    await wait(5000)

    await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(screen.queryByText('A conexão está lenta')).toBeNull()
    await wait(4900)
    expect(screen.queryByText('A conexão está lenta')).toBeNull()
    await wait(100)
    expect(screen.getByText('A conexão está lenta')).toBeOnTheScreen()

    await answer(1)
    expect(screen.getByText(/Início/)).toBeOnTheScreen()
  })
})

describe('an attempt already replaced', () => {
  it('still decides if its answer comes first', async () => {
    const { answer } = holdApi()
    await open()
    await wait(5000)
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }))

    await answer(0)

    expect(screen.getByText('Início de Bruno Reis')).toBeOnTheScreen()
  })
})

describe('no connection', () => {
  it('says so at once, before the 5 s and before the icon has assembled', async () => {
    fetchSpy.mockImplementation(unreachable)

    await open()
    await wait(0)

    expect(screen.getByText('Sem conexão')).toBeOnTheScreen()
    expect(
      screen.getByText('Verifique a internet ou abra com a última versão salva neste aparelho.'),
    ).toBeOnTheScreen()
    await wait(6000)
    expect(screen.getByText('Sem conexão')).toBeOnTheScreen()
  })

  it('offers no saved version when there is none', async () => {
    fetchSpy.mockImplementation(unreachable)

    await open({ savedReads: false })
    await wait(0)

    expect(screen.getByText('Verifique a internet e tente de novo.')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Abrir sem conexão' })).toBeNull()
  })

  it('"Tentar de novo" opens Início once the connection is back', async () => {
    fetchSpy.mockImplementation(unreachable)
    await open()
    await assembled()
    fetchSpy.mockImplementation(api)

    await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }))
    await wait(0)

    expect(screen.getByText('Início de Bruno Reis')).toBeOnTheScreen()
  })

  it('a check given up on does not say "Sem conexão" over the one that replaced it', async () => {
    const fail: (() => void)[] = []
    fetchSpy.mockImplementation(
      () => new Promise((_, reject) => fail.push(() => reject(new TypeError('timeout')))),
    )
    await open()
    await wait(5000)
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }))

    await settle(() => fail[0]())

    expect(screen.queryByText('Sem conexão')).toBeNull()
  })
})

describe('Clerk opened from its offline cache', () => {
  const retry = async () => {
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }))
    await wait(0)
  }

  it('says "Sem conexão" at once with an expired token, and never turns into "lenta"', async () => {
    fakeClerk.openOffline()
    await open()
    await wait(0)
    expect(screen.getByText('Sem conexão')).toBeOnTheScreen()

    await wait(6000)

    expect(screen.getByText('Sem conexão')).toBeOnTheScreen()
  })

  it('keeps "lenta" when Clerk gives up on a slow network, until the check fails', async () => {
    const { reachClerk } = fakeClerk.openOffline({ hangs: true })
    fakeClerk.startLoading()
    await open()
    await wait(5000)
    expect(screen.getByText('A conexão está lenta')).toBeOnTheScreen()

    await wait(2000)
    await settle(() => fakeClerk.finishLoading())
    expect(screen.getByText('A conexão está lenta')).toBeOnTheScreen()
    await wait(9000)
    expect(screen.getByText('A conexão está lenta')).toBeOnTheScreen()

    await wait(1000)
    expect(screen.getByText('Sem conexão')).toBeOnTheScreen()

    reachClerk()
    await retry()
    expect(screen.getByText('Início de Bruno Reis')).toBeOnTheScreen()
  })

  it('says so at once even if "Tentar de novo" came before Clerk finished loading', async () => {
    fakeClerk.openOffline({ hangs: true })
    fakeClerk.startLoading()
    await open()
    await wait(5000)
    await retry()

    await settle(() => fakeClerk.finishLoading())

    expect(screen.getByText('Sem conexão')).toBeOnTheScreen()
  })

  it.each([
    ['an expired token', true],
    ['an empty cache', false],
  ])('"Tentar de novo" keeps the Session and opens Início: %s', async (_, cached) => {
    const { reachClerk } = fakeClerk.openOffline({ cached })
    await open()
    await assembled()

    await retry()
    expect(screen.getByText('Sem conexão')).toBeOnTheScreen()
    expect(useSession.getState().session).not.toBeNull()

    reachClerk()
    await retry()
    expect(screen.getByText('Início de Bruno Reis')).toBeOnTheScreen()
  })

  it.each([
    ['an expired token', true],
    ['an empty cache', false],
  ])('a real refusal still goes to the login: %s', async (_, cached) => {
    const { reachClerk } = fakeClerk.openOffline({ cached, revoked: true })
    await open()
    await assembled()

    reachClerk()
    await retry()

    expect(screen.getByText('Login')).toBeOnTheScreen()
    expect(useSession.getState().endedBecause).toBe('UNAUTHENTICATED')
  })

  it('the requests of Início never end the Session while Clerk has not recovered', async () => {
    fakeClerk.openOffline({ cached: false })
    await open()
    await assembled()
    await fireEvent.press(screen.getByRole('button', { name: 'Abrir sem conexão' }))

    await act(async () => {
      await expect(apiClient.send('POST', '/groups')).rejects.toMatchObject({ code: 'NETWORK' })
    })

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(screen.getByText('Início de Nome Antigo')).toBeOnTheScreen()
  })
})

describe('"Abrir sem conexão"', () => {
  it('opens Início with what is saved, and a later refusal goes to the login', async () => {
    await fakeClerk.signOut()
    const { answer } = holdApi()
    await open()
    await wait(5000)

    await fireEvent.press(screen.getByRole('button', { name: 'Abrir sem conexão' }))
    expect(screen.getByText('Início de Nome Antigo')).toBeOnTheScreen()

    await answer()
    expect(screen.getByText('Login')).toBeOnTheScreen()
  })
})
