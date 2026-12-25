import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'

import { networkError } from '@/shared/lib/api-error'

import { eventsRepository, participantsRepository } from '../api'
import { EventScreen } from '../components/event-screen'
import { TimelineScreen } from '../components/timeline-screen'
import { renderAs } from './render-as'
import { setToday } from './set-today'

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() }
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }))

const LU = 5
/** Goes to no Event. */
const TIAGO = 9
const TURNE_MINAS_DRAFT = 2
const MANAUS = 3
const ENSAIO_DA_BANDA = 4
const FESTIVAL_CANCELLED = 5
const EXPLANATION =
  'Você não está entre os Participants, então a programação deste Event não aparece para você. Se vai, fale com a produção.'
const FINISHED_EXPLANATION =
  'Você não estava entre os Participants, então a programação deste Event não aparece para você.'

beforeEach(() => {
  mockRouter.push.mockClear()
  setToday('2026-11-01T12:00:00-03:00')
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('an Event the Viewer does not go to', () => {
  it('shows only where and when, why there is no schedule, and who goes', async () => {
    await renderAs(TIAGO, <EventScreen eventId={MANAUS} />)

    expect(await screen.findByText('VOCÊ NÃO VAI')).toBeOnTheScreen()
    expect(screen.getByText('Saída Manaus')).toBeOnTheScreen()
    expect(screen.getByText('Manaus, AM')).toBeOnTheScreen()
    expect(screen.getByText('20 a 22 de nov.')).toBeOnTheScreen()
    expect(screen.getByText('3 dias')).toBeOnTheScreen()
    expect(screen.getByText(EXPLANATION)).toBeOnTheScreen()
    expect(await screen.findByText('4 Participants')).toBeOnTheScreen()
    expect(screen.getByText('Matias')).toBeOnTheScreen()
    expect(screen.queryByRole('tab')).toBeNull()
    expect(screen.queryByText(/Passagem de som/)).toBeNull()
  })

  it('of a Finished event, says they were not among who went, once it is over there', async () => {
    // Already the 23rd in São Paulo, still the 22nd in Manaus.
    setToday('2026-11-22T23:59:00-04:00')
    const { unmount } = await renderAs(TIAGO, <EventScreen eventId={MANAUS} />)
    expect(await screen.findByText(EXPLANATION)).toBeOnTheScreen()
    expect(
      await screen.findByRole('button', { name: /^Quem vai, 4 Participants/ }),
    ).toBeOnTheScreen()
    expect(screen.queryByText('ENCERRADO')).toBeNull()
    await unmount()

    setToday('2026-11-23T00:01:00-04:00')
    await renderAs(TIAGO, <EventScreen eventId={MANAUS} />)
    expect(await screen.findByText(FINISHED_EXPLANATION)).toBeOnTheScreen()
    expect(screen.queryByText(/fale com a produção/)).toBeNull()
    expect(screen.getByText('VOCÊ NÃO VAI')).toBeOnTheScreen()
    expect(screen.getByText('ENCERRADO')).toBeOnTheScreen()
    expect(
      await screen.findByRole('button', { name: /^Participants, 4 Participants, / }),
    ).toBeOnTheScreen()
    expect(screen.getByText('Participants')).toBeOnTheScreen()
    expect(screen.queryByText('Quem vai')).toBeNull()
  })

  it('says the weekday and "um dia" for an Event of a single day', async () => {
    await renderAs(LU, <EventScreen eventId={ENSAIO_DA_BANDA} />)

    expect(await screen.findByText('dom., 8 de nov.')).toBeOnTheScreen()
    expect(screen.getByText('um dia')).toBeOnTheScreen()
    expect(await screen.findByText('1 Participant')).toBeOnTheScreen()
  })

  it('shows four of who goes and "+ N", the card opening the whole list', async () => {
    const names = [
      'Matias Costa',
      'Alice Lima',
      'Tiago Souza',
      'Bruno Reis',
      'Rafa Dias',
      'Caio Melo',
    ]
    jest
      .spyOn(participantsRepository, 'list')
      .mockResolvedValue(
        names.map((name, i) => ({ userId: 20 + i, name, phone: '+5527999990000', role: 'VIEWER' })),
      )
    await renderAs(TIAGO, <EventScreen eventId={MANAUS} />)

    const card = await screen.findByRole('button', {
      name: 'Quem vai, 6 Participants, Matias Costa, Alice Lima, Tiago Souza, Bruno Reis, e mais 2',
    })
    expect(screen.getByText('Bruno')).toBeOnTheScreen()
    expect(screen.queryByText('Rafa')).toBeNull()
    expect(screen.getByText('+ 2')).toBeOnTheScreen()

    await fireEvent.press(card)

    expect(mockRouter.push).toHaveBeenCalledWith(`/events/${MANAUS}/participants`)
  })

  it('keeps where, when and why when who goes cannot be read, offering to try again', async () => {
    jest.spyOn(participantsRepository, 'list').mockRejectedValue(networkError())
    await renderAs(TIAGO, <EventScreen eventId={MANAUS} />)

    expect(await screen.findByRole('button', { name: 'Tentar de novo' })).toBeOnTheScreen()
    expect(screen.getByText('Manaus, AM')).toBeOnTheScreen()
    expect(screen.getByText(EXPLANATION)).toBeOnTheScreen()
  })

  it('without a connection, keeps the last read and says when it is from', async () => {
    const { client } = await renderAs(TIAGO, <EventScreen eventId={MANAUS} />)
    await screen.findByText('4 Participants')
    const get = jest.spyOn(eventsRepository, 'get').mockRejectedValue(networkError())

    await act(() => client.refetchQueries({ queryKey: ['events', MANAUS], exact: true }))

    expect(await screen.findByText(/salv[ao] às/i)).toBeOnTheScreen()
    expect(screen.getByText('Manaus, AM')).toBeOnTheScreen()
    get.mockRestore()
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }))
    await waitFor(() => expect(screen.queryByText(/salv[ao] às/i)).toBeNull())
  })

  it('reads the Event and who goes again together when neither came', async () => {
    const list = jest.spyOn(participantsRepository, 'list').mockRejectedValue(networkError())
    const { client } = await renderAs(TIAGO, <EventScreen eventId={MANAUS} />)
    await screen.findByText(EXPLANATION)
    const get = jest.spyOn(eventsRepository, 'get').mockRejectedValue(networkError())
    await act(() => client.refetchQueries({ queryKey: ['events', MANAUS], exact: true }))
    await screen.findByText(/salv[ao] às/i)
    get.mockRestore()
    list.mockRestore()

    await fireEvent.press(screen.getAllByRole('button', { name: 'Tentar de novo' })[0])

    expect(await screen.findByText('4 Participants')).toBeOnTheScreen()
  })

  it('says so of an Event in Draft too, never that it is a Draft', async () => {
    await renderAs(TIAGO, <EventScreen eventId={TURNE_MINAS_DRAFT} />)

    expect(await screen.findByText('VOCÊ NÃO VAI')).toBeOnTheScreen()
    expect(await screen.findByText('0 Participants')).toBeOnTheScreen()
    expect(screen.queryByText(/RASCUNHO/)).toBeNull()
  })

  it('does not say so to who goes to an Event in Draft: where, when and how many go', async () => {
    const event = await eventsRepository.get(TURNE_MINAS_DRAFT)
    jest.spyOn(eventsRepository, 'get').mockResolvedValue({ ...event, isParticipant: true })
    await renderAs(LU, <EventScreen eventId={TURNE_MINAS_DRAFT} />)

    expect(
      await screen.findByRole('button', { name: 'Participants, 0 de 5 do Group vão' }),
    ).toBeOnTheScreen()
    expect(screen.queryByText('VOCÊ NÃO VAI')).toBeNull()
  })

  it('Cancelled, says only that it will not happen, and who was going', async () => {
    await renderAs(TIAGO, <EventScreen eventId={FESTIVAL_CANCELLED} />)

    expect(await screen.findByText('Este Event não vai mais acontecer.')).toBeOnTheScreen()
    expect(screen.getByText('CANCELADO')).toBeOnTheScreen()
    expect(screen.queryByText('VOCÊ NÃO VAI')).toBeNull()
    expect(screen.queryByText(EXPLANATION)).toBeNull()
    expect(await screen.findByText('4 Participants')).toBeOnTheScreen()
  })

  it('says the same on the Timeline, opened by its address', async () => {
    await renderAs(TIAGO, <TimelineScreen eventId={MANAUS} />)

    expect(await screen.findByText(EXPLANATION)).toBeOnTheScreen()
  })
})
