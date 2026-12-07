import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react-native'

import { mockBackend } from '@/shared/mock-backend'
import { useSession, userSchema } from '@/shared/session'

import { EventScreen } from '../components/event-screen'
import { ItemScreen } from '../components/item-screen'
import { TimelineScreen } from '../components/timeline-screen'

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() }
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }))

const LU = 5
const MANAUS = 3
const PASSAGEM = 6
const ALMOCO = 7
const TRANSLADO = 8
const CARRO_1 = 3
const BRUNO = { email: 'bruno.reis@example.com' }

/** Lu opens a screen of the Event, with nothing read before (a new opening). */
async function luOpens(ui: React.ReactElement) {
  const user = userSchema.parse(mockBackend.user(LU))
  useSession.setState({ session: { id: `demo-${LU}`, user, live: false } })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

/** Lu opens the Event and its Last seen is marked; then she leaves it. */
async function luVisits() {
  const markSeen = jest.spyOn(mockBackend, 'markSeen')
  const view = await luOpens(<EventScreen eventId={MANAUS} />)
  await waitFor(() => expect(markSeen).toHaveBeenCalled())
  await markSeen.mock.results.at(-1)!.value
  markSeen.mockRestore()
  await view.unmount()
}

describe('since the last visit, for a Participant', () => {
  it('strikes "15:00" beside "16:00" on the first visit after the change, and not on the next', async () => {
    await mockBackend.updateItem(BRUNO, MANAUS, PASSAGEM, { time: '15:00' })
    await luVisits()
    await mockBackend.updateItem(BRUNO, MANAUS, PASSAGEM, { time: '16:00' })

    const first = await luOpens(<TimelineScreen eventId={MANAUS} />)
    const changed = await screen.findByRole('button', { name: /Passagem de som/ })
    expect(changed.props.accessibilityLabel).toMatch(/^antes 15:00, 16:00, Passagem de som/)
    expect(within(changed).getByText('15:00')).toHaveStyle({ textDecorationLine: 'line-through' })
    await first.unmount()

    await luOpens(<TimelineScreen eventId={MANAUS} />)
    const next = await screen.findByRole('button', { name: /Passagem de som/ })
    expect(next.props.accessibilityLabel).toMatch(/^16:00, Passagem de som/)
  })

  it('counts the changes on the Summary and marks the new time there too', async () => {
    await luVisits()
    await mockBackend.updateItem(BRUNO, MANAUS, PASSAGEM, { time: '17:00' })

    await luOpens(<EventScreen eventId={MANAUS} />)

    expect(await screen.findByText('1 MUDANÇA')).toBeOnTheScreen()
    const card = screen.getByRole('button', { name: /Passagem de som/ })
    expect(card.props.accessibilityLabel).toMatch(/antes 16:00, 17:00, Passagem de som/)
  })

  it('marks Lu as having joined Carro 1 and Jacque, who left it, struck', async () => {
    await mockBackend.updateField(BRUNO, MANAUS, TRANSLADO, CARRO_1, {
      people: [{ userId: 3 }, { userId: 4 }, { name: 'Seu Raimundo' }],
    })
    await luVisits()
    await mockBackend.updateField(BRUNO, MANAUS, TRANSLADO, CARRO_1, {
      people: [{ userId: 3 }, { userId: LU }, { name: 'Seu Raimundo' }],
    })

    await luOpens(<ItemScreen eventId={MANAUS} itemId={TRANSLADO} />)

    const you = await screen.findByLabelText('Você, entrou')
    expect(within(you).getByText('ENTROU')).toBeOnTheScreen()
    const jacque = screen.getByLabelText('Jacque Moreira, saiu')
    expect(within(jacque).getByText('Jacque Moreira')).toHaveStyle({
      textDecorationLine: 'line-through',
    })
    expect(within(jacque).getByText('SAIU')).toBeOnTheScreen()
  })

  it('shows an item gone since as a ghost, "você não está mais neste item", that opens nothing', async () => {
    await luVisits()
    await mockBackend.deleteItem(BRUNO, MANAUS, ALMOCO)

    await luOpens(<TimelineScreen eventId={MANAUS} />)

    expect(await screen.findByText('você não está mais neste item')).toBeOnTheScreen()
    expect(screen.getByText('Almoço')).toHaveStyle({ textDecorationLine: 'line-through' })
    expect(screen.queryByRole('button', { name: /Almoço/ })).toBeNull()
  })

  it('shows an item published since as new, never struck', async () => {
    await luVisits()
    const draft = await mockBackend.createItem(BRUNO, MANAUS, {
      name: 'Ensaio no hotel',
      date: '2026-11-21',
      time: '11:00',
    })
    await mockBackend.updateItem(BRUNO, MANAUS, draft.id, { time: '12:00' })
    await mockBackend.publishItem(BRUNO, MANAUS, draft.id)

    await luOpens(<TimelineScreen eventId={MANAUS} />)

    const row = await screen.findByRole('button', { name: /Ensaio no hotel/ })
    expect(row.props.accessibilityLabel).toBe('12:00, Ensaio no hotel, novo')
    expect(within(row).getByText('NOVO')).toBeOnTheScreen()
  })
})
