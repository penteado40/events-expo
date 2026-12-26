import { fireEvent, screen, waitFor, within } from '@testing-library/react-native'
import { Text } from 'react-native'

import { mockBackend } from '@/shared/mock-backend'

import { EventScreen } from '../components/event-screen'
import { ItemScreen } from '../components/item-screen'
import { TimelineScreen } from '../components/timeline-screen'
import { useUpdateEvent } from '../hooks/use-save-event'
import { renderAs } from './render-as'

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() }
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }))

const LU = 5
/** Goes to no Event. */
const TIAGO = 9
const OWNER = 2
/** In Draft. */
const MINAS = 2
const MANAUS = 3
const PASSAGEM = 6
const ALMOCO = 7
const TRANSLADO = 8
const CARRO_1 = 3
const BRUNO = { email: 'bruno.reis@example.com' }

/** Lu opens a screen of the Event, with nothing read before (a new opening). */
const luOpens = (ui: React.ReactElement) => renderAs(LU, ui)

/** Someone opens the Event and their Last seen is marked; then they leave it. */
async function visits(userId: number, eventId = MANAUS) {
  const markSeen = jest.spyOn(mockBackend, 'markSeen')
  const view = await renderAs(userId, <EventScreen eventId={eventId} />)
  await waitFor(() => expect(markSeen).toHaveBeenCalled())
  await markSeen.mock.results.at(-1)!.value
  markSeen.mockRestore()
  await view.unmount()
}
const luVisits = () => visits(LU)

const struck = { textDecorationLine: 'line-through' } as const

describe('since the Last seen, for a Participant', () => {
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

describe('since the Last seen, for who does not go and for the production', () => {
  it('strikes where and when for a Viewer who does not go, and not on the next visit', async () => {
    await visits(TIAGO)
    const { place, period } = await mockBackend.event(BRUNO, MANAUS)
    await mockBackend.updateEvent(BRUNO, MANAUS, {
      place: 'Belém, PA',
      period: { ...period, endDate: '2026-11-23' },
    })

    const first = await renderAs(TIAGO, <EventScreen eventId={MANAUS} />)
    expect(await screen.findByLabelText('antes Manaus, AM')).toHaveStyle(struck)
    expect(screen.getByLabelText('antes 20 a 22 de nov.')).toHaveStyle(struck)
    expect(screen.getByText('Belém, PA')).toBeOnTheScreen()
    expect(screen.queryByText(/MUDANÇA/)).toBeNull()
    await first.unmount()
    await visits(TIAGO)

    await renderAs(TIAGO, <EventScreen eventId={MANAUS} />)
    await screen.findByText('Belém, PA')
    expect(screen.queryByLabelText(/^antes/)).toBeNull()
    await mockBackend.updateEvent(BRUNO, MANAUS, { place, period })
  })

  it.each([
    ['the Owner', OWNER],
    ['a Viewer', TIAGO],
  ])('marks the visit of %s to an Event in Draft', async (_, userId) => {
    const markSeen = jest.spyOn(mockBackend, 'markSeen')

    await renderAs(userId, <EventScreen eventId={MINAS} />)

    await waitFor(() => expect(markSeen).toHaveBeenCalledTimes(1))
    expect(markSeen.mock.calls[0][1]).toBe(MINAS)
    markSeen.mockRestore()
  })

  it('strikes over the Owner’s line only what changed in where and when', async () => {
    const { place } = await mockBackend.event(BRUNO, MINAS)
    await visits(OWNER, MINAS)
    await mockBackend.updateEvent(BRUNO, MINAS, { place: 'Ouro Preto, MG' })

    await renderAs(OWNER, <EventScreen eventId={MINAS} />)

    expect(await screen.findByLabelText(`antes ${place}`)).toHaveStyle(struck)
    expect(screen.getByText(/^Ouro Preto, MG · /)).toBeOnTheScreen()
    expect(screen.queryByText(/MUDANÇA/)).toBeNull()
  })

  it('strikes the Owner’s own change of place as soon as it is saved', async () => {
    const { place } = await mockBackend.event(BRUNO, MANAUS)
    await visits(OWNER)
    const markSeen = jest.spyOn(mockBackend, 'markSeen')
    function Save() {
      const update = useUpdateEvent(MANAUS)
      return <Text onPress={() => update.mutate({ place: 'Santarém, PA' })}>salvar o lugar</Text>
    }
    await renderAs(
      OWNER,
      <>
        <EventScreen eventId={MANAUS} />
        <Save />
      </>,
    )
    await waitFor(() => expect(markSeen).toHaveBeenCalledTimes(1))
    markSeen.mockRestore()

    await fireEvent.press(screen.getByText('salvar o lugar'))

    expect(await screen.findByLabelText(`antes ${place}`)).toHaveStyle(struck)
    expect(screen.getByText(/^Santarém, PA · /)).toBeOnTheScreen()
    await mockBackend.updateEvent(BRUNO, MANAUS, { place })
  })

  it('shows the Owner their own change struck, and "RASCUNHO" struck once published', async () => {
    const draft = await mockBackend.createItem(BRUNO, MANAUS, {
      name: 'Ensaio no palco',
      date: '2026-11-21',
      time: '11:00',
    })
    await visits(OWNER)
    await mockBackend.updateItem(BRUNO, MANAUS, draft.id, { time: '12:00' })
    await mockBackend.publishItem(BRUNO, MANAUS, draft.id)

    await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)

    const row = await screen.findByLabelText(/Ensaio no palco/)
    expect(row.props.accessibilityLabel).toBe('antes 11:00, 12:00, Ensaio no palco, antes rascunho')
    expect(within(row).getByText('RASCUNHO')).toHaveStyle(struck)
  })

  it('strikes "CANCELADO" once uncancelled, and adds nothing when cancelled', async () => {
    const lanche = await mockBackend.createItem(BRUNO, MANAUS, {
      name: 'Lanche',
      date: '2026-11-21',
      time: '17:00',
    })
    await mockBackend.publishItem(BRUNO, MANAUS, lanche.id)
    await visits(OWNER)
    await mockBackend.cancelItem(BRUNO, MANAUS, lanche.id)
    const first = await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)
    const cancelled = await screen.findByLabelText(/Lanche/)
    expect(cancelled.props.accessibilityLabel).toBe('17:00, Lanche, cancelado')
    expect(within(cancelled).getByText('CANCELADO')).not.toHaveStyle(struck)
    await first.unmount()
    await visits(OWNER)
    await mockBackend.uncancelItem(BRUNO, MANAUS, lanche.id)

    await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)

    const back = await screen.findByLabelText(/Lanche/)
    expect(back.props.accessibilityLabel).toBe('17:00, Lanche, antes cancelado')
    expect(within(back).getByText('CANCELADO')).toHaveStyle(struck)
  })

  it('tells the production a ghost is an item deleted', async () => {
    const old = await mockBackend.createItem(BRUNO, MANAUS, { name: 'Reunião' })
    await visits(OWNER)
    await mockBackend.deleteItem(BRUNO, MANAUS, old.id)

    await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)

    const ghost = await screen.findByLabelText(/Reunião/)
    expect(within(ghost).getByText('item apagado')).toBeOnTheScreen()
    expect(within(ghost).getByText('Reunião')).toHaveStyle(struck)
  })

  it('strikes the Fields changed and removed in the Owner’s sheet of the item', async () => {
    const input = { type: 'TEXT', name: 'Figurino', value: 'azul' }
    const item = await mockBackend.createItem(BRUNO, MANAUS, { name: 'Avisos' })
    const kept = await mockBackend.addField(BRUNO, MANAUS, item.id, input)
    const gone = await mockBackend.addField(BRUNO, MANAUS, item.id, {
      ...input,
      name: 'Obs',
      value: 'Levar cabos',
    })
    await visits(OWNER)
    await mockBackend.updateField(BRUNO, MANAUS, item.id, kept.id, { value: 'verde' })
    await mockBackend.deleteField(BRUNO, MANAUS, item.id, gone.id)

    await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)
    await fireEvent.press(await screen.findByRole('button', { name: /Avisos/ }))

    expect(await screen.findByLabelText('antes azul')).toHaveStyle(struck)
    expect(screen.getByText('verde')).toBeOnTheScreen()
    expect(screen.getByLabelText('Obs apagado, antes Levar cabos')).toBeOnTheScreen()
  })
})

describe('since the Last seen, the places and the Fields of an item', () => {
  it('strikes the old place and the old Highlight on the Timeline, the Summary and the item', async () => {
    const show = await mockBackend.createItem(BRUNO, MANAUS, {
      name: 'Segundo show',
      date: '2026-11-21',
      time: '22:00',
      place: { name: 'Arena', timezone: null },
    })
    const figurino = await mockBackend.addField(BRUNO, MANAUS, show.id, {
      type: 'TEXT',
      name: 'Figurino',
      value: 'azul',
      highlight: true,
    })
    await mockBackend.publishItem(BRUNO, MANAUS, show.id)
    await luVisits()
    await mockBackend.updateItem(BRUNO, MANAUS, show.id, {
      place: { name: 'Teatro', timezone: 'America/Sao_Paulo' },
    })
    await mockBackend.updateField(BRUNO, MANAUS, show.id, figurino.id, { value: 'verde' })
    const spoken =
      /antes Arena, Teatro · antes horário de Manaus, horário de São Paulo(, | · )Figurino: antes azul, verde/

    const item = await luOpens(<ItemScreen eventId={MANAUS} itemId={show.id} />)
    expect(await screen.findByLabelText('antes Arena')).toHaveStyle(struck)
    expect(screen.getByLabelText('antes horário de Manaus')).toHaveStyle(struck)
    expect(screen.getByLabelText('antes azul')).toHaveStyle(struck)
    await item.unmount()

    const summary = await luOpens(<EventScreen eventId={MANAUS} />)
    const card = await screen.findByRole('button', { name: /Segundo show/ })
    expect(card.props.accessibilityLabel).toMatch(spoken)
    expect(within(card).getByText('azul')).toHaveStyle(struck)
    expect(within(card).getByText('verde')).toHaveStyle({ color: '#AB331C' })
    expect(within(card).getByText('Teatro')).toHaveStyle({ color: '#AB331C' })
    await summary.unmount()

    // Her visit to the Summary marked it: changed again, for the Timeline.
    await mockBackend.updateField(BRUNO, MANAUS, show.id, figurino.id, { value: 'branco' })
    await luOpens(<TimelineScreen eventId={MANAUS} />)
    const row = await screen.findByRole('button', { name: /Segundo show/ })
    expect(row.props.accessibilityLabel).toMatch(/Figurino: antes verde, branco/)
    expect(within(row).getByText('verde')).toHaveStyle(struck)
    // On the cover's gradient the new value is told by weight, not by the coral.
    expect(within(row).getByText('branco')).toHaveStyle({ color: '#FFFFFF' })
  })

  it('strikes the old time and place at the top of the Owner’s sheet', async () => {
    const lanche = await mockBackend.createItem(BRUNO, MANAUS, {
      name: 'Café',
      date: '2026-11-21',
      time: '09:00',
      place: { name: 'Arena', timezone: null },
    })
    await visits(OWNER)
    await mockBackend.updateItem(BRUNO, MANAUS, lanche.id, {
      time: '10:00',
      place: { name: 'Teatro', timezone: null },
    })
    await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)

    await fireEvent.press(await screen.findByRole('button', { name: /Café/ }))

    const top = await screen.findByLabelText('antes 09:00, 10:00, antes Arena, Teatro')
    expect(within(top).getByText('09:00')).toHaveStyle(struck)
    expect(within(top).getByText('Arena')).toHaveStyle(struck)
  })

  it('marks a Field created since "NOVO" and strikes one removed, on the item', async () => {
    const input = { type: 'TEXT', name: 'Senha', value: 'abc' }
    const wifi = await mockBackend.createItem(BRUNO, MANAUS, { name: 'Wi-Fi' })
    await mockBackend.publishItem(BRUNO, MANAUS, wifi.id)
    const gone = await mockBackend.addField(BRUNO, MANAUS, wifi.id, input)
    await luVisits()
    await mockBackend.deleteField(BRUNO, MANAUS, wifi.id, gone.id)
    await mockBackend.addField(BRUNO, MANAUS, wifi.id, { ...input, name: 'Rede' })

    await luOpens(<ItemScreen eventId={MANAUS} itemId={wifi.id} />)

    expect(await screen.findByText('Rede')).toBeOnTheScreen()
    expect(screen.getByText('NOVO')).toBeOnTheScreen()
    expect(screen.getByLabelText('Senha apagado, antes abc')).toBeOnTheScreen()
  })
})
