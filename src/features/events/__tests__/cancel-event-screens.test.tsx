import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native'

import { mockBackend } from '@/shared/mock-backend'

import { EventScreen } from '../components/event-screen'
import { TimelineScreen } from '../components/timeline-screen'
import { renderAs } from './render-as'

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() }
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }))

const OWNER = 2
/** Matias goes to every Event below; Tiago to none. */
const PARTICIPANT = 3
const NOT_GOING = 9
const BRUNO = { email: 'bruno.reis@example.com' }
const DRAFT = 2
const MANAUS = 3
const FROZEN_NOTICE =
  'Este Event não vai mais acontecer. A programação fica aqui para consulta e não muda enquanto estiver cancelado.'

const button = (name: string) => screen.queryByRole('button', { name })
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }))
const sheet = () => within(screen.getByTestId('sheet'))
const confirmCancel = () => fireEvent.press(sheet().getByRole('button', { name: 'Cancelar Event' }))

/** Every test leaves the shared Events as they were. */
afterEach(async () => {
  for (const id of [DRAFT, MANAUS]) {
    if ((await mockBackend.event(BRUNO, id)).cancelled) await mockBackend.uncancelEvent(BRUNO, id)
  }
})

describe('cancelling an Event, for its Owner', () => {
  it('asks first: "Voltar" leaves it as it was', async () => {
    await renderAs(OWNER, <EventScreen eventId={MANAUS} />)
    await screen.findByText('Saída Manaus')

    await press('Cancelar Event')

    expect(sheet().getByText(/^Cancelar Saída Manaus\?/)).toBeOnTheScreen()
    expect(sheet().getByText(/Nada é apagado, e dá para descancelar depois/)).toBeOnTheScreen()
    await fireEvent.press(sheet().getByRole('button', { name: 'Voltar' }))

    expect((await mockBackend.event(BRUNO, MANAUS)).cancelled).toBe(false)
  })

  it('confirmed, freezes it: CANCELADO, the notice, and nothing to edit', async () => {
    await renderAs(OWNER, <EventScreen eventId={MANAUS} />)
    await screen.findByText('Saída Manaus')

    await press('Cancelar Event')
    await confirmCancel()

    expect(await screen.findByText('CANCELADO')).toBeOnTheScreen()
    expect(screen.getByText(FROZEN_NOTICE)).toBeOnTheScreen()
    for (const gone of ['Editar', '+ Item', 'Cancelar Event']) expect(button(gone)).toBeNull()
    expect((await mockBackend.event(BRUNO, MANAUS)).cancelled).toBe(true)
  })

  it('cancels an Event in Draft, and "Descancelar" gives the Draft back', async () => {
    await renderAs(OWNER, <EventScreen eventId={DRAFT} />)
    await screen.findByText('Turnê Minas')

    await press('Cancelar Event')
    await confirmCancel()
    await screen.findByText('CANCELADO')
    expect(button('Publicar')).toBeNull()
    await press('Descancelar')

    expect(await screen.findByText(/^RASCUNHO/)).toBeOnTheScreen()
    expect(screen.queryByText('CANCELADO')).toBeNull()
    for (const back of ['Editar', '+ Item', 'Cancelar Event', 'Publicar']) {
      expect(button(back)).toBeOnTheScreen()
    }
  })

  it('says why when the API refuses, and catches up with the Event', async () => {
    await renderAs(OWNER, <EventScreen eventId={MANAUS} />)
    await screen.findByText('Saída Manaus')
    // Another Owner got there first.
    await mockBackend.cancelEvent(BRUNO, MANAUS)

    await press('Cancelar Event')
    await confirmCancel()

    expect(
      await screen.findByText('O Event está cancelado. Descancele para alterar.'),
    ).toBeOnTheScreen()
    await waitFor(() => expect(button('Descancelar')).toBeOnTheScreen())
  })

  it('drops the refusal once the Event is uncancelled elsewhere', async () => {
    const refusal = 'O Event está cancelado. Descancele para alterar.'
    const { client } = await renderAs(OWNER, <EventScreen eventId={MANAUS} />)
    await screen.findByText('Saída Manaus')
    await mockBackend.cancelEvent(BRUNO, MANAUS)
    await press('Cancelar Event')
    await confirmCancel()
    await screen.findByText(refusal)
    await waitFor(() => expect(button('Descancelar')).toBeOnTheScreen())

    await mockBackend.uncancelEvent(BRUNO, MANAUS)
    await act(() => client.invalidateQueries())

    await waitFor(() => expect(button('Cancelar Event')).toBeOnTheScreen())
    expect(screen.queryByText(refusal)).toBeNull()
  })
})

describe('an Event cancelled by another Owner meanwhile', () => {
  it('refuses the item action with the message, and the Timeline freezes', async () => {
    await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)
    await fireEvent.press(await screen.findByRole('button', { name: /Passagem de som/ }))
    await mockBackend.cancelEvent(BRUNO, MANAUS)

    await press('Cancelar item')

    expect(
      await screen.findByText('O Event está cancelado. Descancele para alterar.'),
    ).toBeOnTheScreen()
    await waitFor(() => expect(button('+ Item')).toBeNull())
  })
})

describe('a Cancelled Event with no items for the person', () => {
  it.each([
    ['Summary', <EventScreen key="summary" eventId={5} />],
    ['Timeline', <TimelineScreen key="timeline" eventId={5} />],
  ])('promises no schedule on the %s', async (_, ui) => {
    await renderAs(PARTICIPANT, ui)

    expect(await screen.findByText('Este Event não vai mais acontecer.')).toBeOnTheScreen()
    expect(screen.queryByText(/está na Timeline/)).toBeNull()
  })
})

describe('a Cancelled Event, for the others', () => {
  beforeEach(() => mockBackend.cancelEvent(BRUNO, MANAUS))

  it('tells a Participant it will not happen, with the schedule to consult', async () => {
    await renderAs(PARTICIPANT, <EventScreen eventId={MANAUS} />)

    expect(await screen.findByText(FROZEN_NOTICE)).toBeOnTheScreen()
    expect(screen.getByText('CANCELADO')).toBeOnTheScreen()
    expect(await screen.findByRole('button', { name: /Passagem de som/ })).toBeOnTheScreen()
    expect(button('Descancelar')).toBeNull()
  })

  it('tells them on the Timeline too', async () => {
    await renderAs(PARTICIPANT, <TimelineScreen eventId={MANAUS} />)

    expect(await screen.findByText(FROZEN_NOTICE)).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: /Passagem de som/ })).toBeOnTheScreen()
  })

  it('tells who does not go only that it will not happen: they have no schedule here', async () => {
    await renderAs(NOT_GOING, <EventScreen eventId={MANAUS} />)

    expect(await screen.findByText('Este Event não vai mais acontecer.')).toBeOnTheScreen()
    expect(button('Descancelar')).toBeNull()
  })
})
