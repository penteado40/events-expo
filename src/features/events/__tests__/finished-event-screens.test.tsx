import { screen } from '@testing-library/react-native'

import { participantsRepository } from '../api'
import { EventScreen } from '../components/event-screen'
import { ParticipantsScreen } from '../components/participants-screen'
import { renderAs } from './render-as'
import { setToday } from './set-today'

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() }
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }))

const OWNER = 2
const LU = 5
/** Goes to no Event. */
const TIAGO = 9
const TURNE_MINAS_DRAFT = 2
/** 20 to 22 Nov., in Manaus' timezone. */
const MANAUS = 3
/** 28 Nov., Cancelled. */
const FESTIVAL_CANCELLED = 5

/** Already the 23rd in São Paulo, still the 22nd in Manaus. */
const LAST_MINUTE = '2026-11-22T23:59:00-04:00'
const OVER = '2026-11-23T00:01:00-04:00'

afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('the badge of a Finished event', () => {
  it('adds ENCERRADO to VOCÊ VAI on a Summary with items, once it is over there', async () => {
    setToday(LAST_MINUTE)
    const { unmount } = await renderAs(LU, <EventScreen eventId={MANAUS} />)
    expect(await screen.findByText('VOCÊ VAI')).toBeOnTheScreen()
    expect(screen.queryByText('ENCERRADO')).toBeNull()
    await unmount()

    setToday(OVER)
    await renderAs(LU, <EventScreen eventId={MANAUS} />)
    expect(await screen.findByText('ENCERRADO')).toBeOnTheScreen()
    expect(screen.getByText('VOCÊ VAI')).toBeOnTheScreen()
  })

  it('shows the Owner ENCERRADO, only once it is over', async () => {
    setToday(LAST_MINUTE)
    const { unmount } = await renderAs(OWNER, <EventScreen eventId={MANAUS} />)
    await screen.findByText('Saída Manaus')
    expect(screen.queryByText('ENCERRADO')).toBeNull()
    await unmount()

    setToday(OVER)
    await renderAs(OWNER, <EventScreen eventId={MANAUS} />)
    expect(await screen.findByText('ENCERRADO')).toBeOnTheScreen()
  })

  it('keeps RASCUNHO beside it, for the Owner of a Draft that is over', async () => {
    setToday('2027-03-15T12:00:00-03:00')
    await renderAs(OWNER, <EventScreen eventId={TURNE_MINAS_DRAFT} />)

    expect(await screen.findByText('ENCERRADO')).toBeOnTheScreen()
    expect(screen.getByText(/^RASCUNHO/)).toBeOnTheScreen()
  })

  it.each([
    ['who goes', LU],
    ['who does not go', TIAGO],
    ['the Owner', OWNER],
  ])('shows %s only CANCELADO on a Cancelled one: it never happened', async (_, user) => {
    setToday('2026-11-29T12:00:00-03:00')
    await renderAs(user, <EventScreen eventId={FESTIVAL_CANCELLED} />)

    expect(await screen.findByText('CANCELADO')).toBeOnTheScreen()
    expect(screen.queryByText('ENCERRADO')).toBeNull()
  })
})

describe('who was on the list of a Finished event', () => {
  const OVER_28 = '2026-11-29T12:00:00-03:00'

  it('is "Participants", and "Quem vai" until it is over', async () => {
    setToday(LAST_MINUTE)
    const { unmount } = await renderAs(LU, <ParticipantsScreen eventId={MANAUS} />)
    expect(await screen.findByRole('header', { name: 'Quem vai' })).toBeOnTheScreen()
    await unmount()

    setToday(OVER)
    await renderAs(LU, <ParticipantsScreen eventId={MANAUS} />)
    expect(await screen.findByRole('header', { name: 'Participants' })).toBeOnTheScreen()
    expect(screen.queryByRole('header', { name: 'Quem vai' })).toBeNull()
  })

  it.each([
    ['going', MANAUS, LAST_MINUTE, 'Participants, 4 de 5 do Group vão'],
    ['on the list', MANAUS, OVER, 'Participants, 4 de 5 do Group na lista'],
    ['going, Cancelled', FESTIVAL_CANCELLED, OVER_28, 'Participants, 4 de 5 do Group vão'],
  ])("counts who is %s on the Owner's card (Event %i at %s)", async (_, eventId, now, name) => {
    setToday(now)
    await renderAs(OWNER, <EventScreen eventId={eventId} />)

    expect(await screen.findByRole('button', { name })).toBeOnTheScreen()
  })

  it.each([
    [LAST_MINUTE, 'Marque quem vai e desmarque quem não vai.', 'não vai', 'todos vão'],
    [OVER, 'Marque quem fica na lista e desmarque quem sai.', 'fora da lista', 'todos na lista'],
  ])('tells the Owner how to mark it, at %s', async (now, how, out, whole) => {
    setToday(now)
    await renderAs(OWNER, <ParticipantsScreen eventId={MANAUS} />)

    expect(
      await screen.findByText(`A lista nasceu copiada do Group ou dos Teams. ${how}`),
    ).toBeOnTheScreen()
    // Tiago, in no Team, is the only one out; every Team is in whole.
    expect(screen.getByText(out)).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: `Cantores, ${whole}` })).toBeDisabled()
  })

  it.each([
    ['before it is over', MANAUS, LAST_MINUTE, 'Ninguém vai a este Event ainda.'],
    ['over', MANAUS, OVER, 'Ninguém na lista deste Event'],
    ['over, Cancelled', FESTIVAL_CANCELLED, OVER_28, 'Ninguém vai a este Event ainda.'],
  ])('says nobody is on it, %s', async (_, eventId, now, empty) => {
    jest.spyOn(participantsRepository, 'list').mockResolvedValue([])
    setToday(now)
    await renderAs(LU, <ParticipantsScreen eventId={eventId} />)

    expect(await screen.findByText(empty)).toBeOnTheScreen()
  })

  it('stays "Quem vai" of a Cancelled one whose days are over', async () => {
    setToday(OVER_28)
    const { unmount } = await renderAs(TIAGO, <EventScreen eventId={FESTIVAL_CANCELLED} />)
    expect(
      await screen.findByRole('button', { name: /^Quem vai, 4 Participants, / }),
    ).toBeOnTheScreen()
    await unmount()

    await renderAs(OWNER, <ParticipantsScreen eventId={FESTIVAL_CANCELLED} />)
    expect(await screen.findByRole('header', { name: 'Quem vai' })).toBeOnTheScreen()
  })
})
