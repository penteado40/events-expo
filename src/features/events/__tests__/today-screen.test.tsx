import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'

import { internalError, networkError } from '@/shared/lib/api-error'
import { mockBackend } from '@/shared/mock-backend'
import { useSession, userSchema } from '@/shared/session'

import { eventsRepository, scheduleRepository } from '../api'
import { TimelineScreen } from '../components/timeline-screen'
import { TodayScreen } from '../components/today-screen'

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() }
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }))

const OWNER = 2
const VOCAL_LIVRE = 1
const MANAUS = 3

/** Only the clock is fake: the query client and the screens keep their real timers. */
function setToday(iso: string) {
  jest.useFakeTimers({
    now: new Date(iso),
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'performance',
    ],
  })
}

async function renderAsOwner(ui: React.ReactElement) {
  const user = userSchema.parse(mockBackend.user(OWNER))
  useSession.setState({ session: { id: `demo-${OWNER}`, user, live: false } })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
  return client
}

afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('"Hoje"', () => {
  it("opens the Timeline of the Event happening today, without the Event's own bar or a way back", async () => {
    setToday('2026-11-21T12:00:00-04:00')

    await renderAsOwner(<TodayScreen groupId={VOCAL_LIVRE} />)

    expect(await screen.findByText('Saída Manaus')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Voltar' })).toBeNull()
    expect(screen.queryByRole('tablist')).toBeNull()
  })

  it('says so when the person goes to no Event ahead', async () => {
    setToday('2030-01-01T12:00:00-03:00')

    await renderAsOwner(<TodayScreen groupId={VOCAL_LIVRE} />)

    expect(
      await screen.findByText('Você não tem nenhum Event em andamento nem marcado.'),
    ).toBeOnTheScreen()
  })
})

describe('"Hoje" when the list does not say where the person goes', () => {
  it('reads the Event itself and opens the one they go to', async () => {
    setToday('2026-11-21T12:00:00-04:00')
    const list = await eventsRepository.listByGroup(VOCAL_LIVRE)
    jest
      .spyOn(eventsRepository, 'listByGroup')
      .mockResolvedValue(list.map((e) => ({ ...e, isParticipant: null })))

    await renderAsOwner(<TodayScreen groupId={VOCAL_LIVRE} />)

    expect(await screen.findByText('Saída Manaus')).toBeOnTheScreen()
  })
})

describe('the Timeline without a connection', () => {
  it('keeps the last read, says when it is from and reads again on "Tentar de novo"', async () => {
    const client = await renderAsOwner(<TimelineScreen eventId={MANAUS} />)
    expect(await screen.findByText('Saída Manaus')).toBeOnTheScreen()
    expect(screen.queryByText('Sem conexão')).toBeNull()

    const get = jest.spyOn(scheduleRepository, 'get').mockRejectedValue(networkError())
    await act(() => client.refetchQueries({ queryKey: ['events', MANAUS, 'schedule'] }))

    expect(await screen.findByText('Sem conexão')).toBeOnTheScreen()
    expect(screen.getByText(/Mostrando a última versão, salvo às \d\d:\d\d\./)).toBeOnTheScreen()
    expect(screen.getByText('Saída Manaus')).toBeOnTheScreen()
    expect(screen.queryByText(/NETWORK/)).toBeNull()

    get.mockRestore()
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }))
    })
    await waitFor(() => expect(screen.queryByText('Sem conexão')).toBeNull())
    expect(screen.getByText('Saída Manaus')).toBeOnTheScreen()
  })

  it('does not say "Sem conexão" for a failure that is not the connection', async () => {
    const client = await renderAsOwner(<TimelineScreen eventId={MANAUS} />)
    expect(await screen.findByText('Saída Manaus')).toBeOnTheScreen()

    jest.spyOn(scheduleRepository, 'get').mockRejectedValue(internalError())
    await act(() => client.refetchQueries({ queryKey: ['events', MANAUS, 'schedule'] }))

    expect(await screen.findByText('Não foi possível atualizar')).toBeOnTheScreen()
    expect(screen.queryByText('Sem conexão')).toBeNull()
  })
})
