import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'

import { internalError, networkError } from '@/shared/lib/api-error'

import { eventsRepository, scheduleRepository } from '../api'
import { EventScreen } from '../components/event-screen'
import { TimelineScreen } from '../components/timeline-screen'
import { NowScreen } from '../components/now-screen'
import { renderAs } from './render-as'
import { setToday } from './set-today'

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() }
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }))

const OWNER = 2
const LU = 5
const VOCAL_LIVRE = 1
const MANAUS = 3

afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
  jest.clearAllMocks()
})

const ENSAIO_GERAL = 6

/** Moves an Event of the list to other dates, as if the production had. */
async function moveEvent(id: number, startDate: string, endDate: string) {
  const list = await eventsRepository.listByGroup(VOCAL_LIVRE)
  jest
    .spyOn(eventsRepository, 'listByGroup')
    .mockResolvedValue(
      list.map((e) => (e.id === id ? { ...e, period: { ...e.period, startDate, endDate } } : e)),
    )
}

describe('"Agora"', () => {
  it("opens the Timeline of the Event happening today, without the Event's own bar or a way back", async () => {
    setToday('2026-11-21T12:00:00-04:00')

    await renderAs(OWNER, <NowScreen groupId={VOCAL_LIVRE} />)

    expect(await screen.findByRole('header', { name: 'Saída Manaus·' })).toBeOnTheScreen()
    expect(screen.getByText('AGORA')).toBeOnTheScreen()
    expect(screen.getByText('HOJE')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Voltar' })).toBeNull()
    expect(screen.queryByRole('tablist')).toBeNull()
  })

  it('ends the visit when another tab is chosen: opening the Event again marks it again', async () => {
    setToday('2026-11-21T12:00:00-04:00')
    const markSeen = jest.spyOn(scheduleRepository, 'markSeen')
    const ui = (selected: boolean, opened: boolean) => (
      <>
        <NowScreen groupId={VOCAL_LIVRE} selected={selected} />
        {opened && <EventScreen eventId={MANAUS} />}
      </>
    )
    const { rerender } = await renderAs(LU, ui(true, false))
    await waitFor(() => expect(markSeen).toHaveBeenCalledTimes(1))

    await rerender(ui(false, false))
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    await rerender(ui(false, true))

    await waitFor(() => expect(markSeen).toHaveBeenCalledTimes(2))
  })

  it('lists the Events happening today as cards, each opening its Timeline', async () => {
    setToday('2026-11-21T12:00:00-04:00')
    await moveEvent(ENSAIO_GERAL, '2026-11-21', '2026-11-21')

    await renderAs(OWNER, <NowScreen groupId={VOCAL_LIVRE} />)

    expect(await screen.findByText('EM ANDAMENTO · 2 EVENTS')).toBeOnTheScreen()
    expect(screen.getAllByText('AGORA')).toHaveLength(2)
    expect(await screen.findByText(/dia 2 de 3/)).toBeOnTheScreen()
    expect(screen.getByText(/dia 1 de 1/)).toBeOnTheScreen()

    fireEvent.press(screen.getByRole('button', { name: /^Saída Manaus/ }))
    expect(mockRouter.push).toHaveBeenCalledWith('/events/3/timeline')
  })

  it('shows the next Event the person goes to in a card that opens its Summary in place', async () => {
    setToday('2026-11-17T12:00:00-04:00')

    await renderAs(OWNER, <NowScreen groupId={VOCAL_LIVRE} />)

    expect(await screen.findByText('SEU PRÓXIMO EVENT')).toBeOnTheScreen()
    expect(screen.getByText('Começa em 3 dias')).toBeOnTheScreen()
    expect(screen.getByText('VOCÊ VAI')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Abrir Event' })).toBeNull()

    fireEvent.press(screen.getByRole('button', { name: /^Saída Manaus/ }))
    expect(await screen.findByText('RESUMO DO EVENT')).toBeOnTheScreen()
    expect(mockRouter.push).not.toHaveBeenCalled()

    fireEvent.press(screen.getByRole('button', { name: 'Abrir Event' }))
    expect(mockRouter.push).toHaveBeenCalledWith('/events/3')
  })

  it('shows an Event starting today as the next one until its first item', async () => {
    setToday('2026-11-20T00:30:00-04:00')

    await renderAs(OWNER, <NowScreen groupId={VOCAL_LIVRE} />)

    expect(await screen.findByText(/^Começa hoje às \d\d:\d\d$/)).toBeOnTheScreen()
    expect(screen.getByText('SEU PRÓXIMO EVENT')).toBeOnTheScreen()
  })

  it('leaves the Event someone was just taken out of, reading the list again', async () => {
    setToday('2026-11-21T12:00:00-04:00')
    const list = await eventsRepository.listByGroup(VOCAL_LIVRE)
    const without = list.map((e) => (e.id === MANAUS ? { ...e, isParticipant: false } : e))
    jest
      .spyOn(eventsRepository, 'listByGroup')
      .mockResolvedValue(without)
      .mockResolvedValueOnce(list)
    jest.spyOn(eventsRepository, 'get').mockResolvedValue(without.find((e) => e.id === MANAUS)!)

    await renderAs(LU, <NowScreen groupId={VOCAL_LIVRE} />)

    expect(await screen.findByRole('header', { name: 'Agora·' })).toBeOnTheScreen()
    expect(await screen.findByText(/SEU PRÓXIMO EVENT|nenhum Event em andamento/)).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Voltar' })).toBeNull()
  })

  it('says in the card of a next Event with no items that the schedule is not out yet', async () => {
    setToday('2026-11-03T12:00:00-03:00')
    await renderAs(LU, <NowScreen groupId={VOCAL_LIVRE} />)

    fireEvent.press(await screen.findByRole('button', { name: /^Ensaio geral/ }))

    expect(await screen.findByText('A programação ainda não saiu.')).toBeOnTheScreen()
    expect(screen.queryByText(/Nada no Resumo/)).toBeNull()
  })

  it('has only its title in the header', async () => {
    setToday('2030-01-01T12:00:00-03:00')

    await renderAs(OWNER, <NowScreen groupId={VOCAL_LIVRE} />)

    expect(await screen.findByRole('header', { name: 'Agora·' })).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Perfil' })).toBeNull()
  })

  it('says so when the person goes to no Event ahead, and leads to Início', async () => {
    setToday('2030-01-01T12:00:00-03:00')

    await renderAs(OWNER, <NowScreen groupId={VOCAL_LIVRE} />)

    expect(
      await screen.findByText('Você não tem nenhum Event em andamento nem marcado.'),
    ).toBeOnTheScreen()
    fireEvent.press(screen.getByRole('button', { name: 'Ver meus Events' }))
    expect(mockRouter.navigate).toHaveBeenCalledWith('/')
  })

  it('keeps the last read of the cards without a connection', async () => {
    setToday('2026-11-17T12:00:00-04:00')
    const { client } = await renderAs(OWNER, <NowScreen groupId={VOCAL_LIVRE} />)
    expect(await screen.findByText('Começa em 3 dias')).toBeOnTheScreen()

    jest.spyOn(eventsRepository, 'listByGroup').mockRejectedValue(networkError())
    await act(() => client.refetchQueries({ queryKey: ['groups', VOCAL_LIVRE, 'events'] }))

    expect(await screen.findByText('Sem conexão')).toBeOnTheScreen()
    expect(screen.getByText('Começa em 3 dias')).toBeOnTheScreen()
  })
})

describe('"Agora" when the list does not say where the person goes', () => {
  it('reads the Event itself and opens the one they go to', async () => {
    setToday('2026-11-21T12:00:00-04:00')
    const list = await eventsRepository.listByGroup(VOCAL_LIVRE)
    jest
      .spyOn(eventsRepository, 'listByGroup')
      .mockResolvedValue(list.map((e) => ({ ...e, isParticipant: null })))

    await renderAs(OWNER, <NowScreen groupId={VOCAL_LIVRE} />)

    expect(await screen.findByRole('header', { name: 'Saída Manaus·' })).toBeOnTheScreen()
  })
})

describe("the Timeline's today", () => {
  it('marks today with "HOJE" and the "agora" line', async () => {
    setToday('2026-11-21T12:00:00-04:00')

    await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)

    expect(await screen.findByText('HOJE')).toBeOnTheScreen()
    expect(screen.getByLabelText(/^Agora, \d\d:\d\d$/)).toBeOnTheScreen()
  })

  it('has neither on a day outside the Event', async () => {
    setToday('2030-01-01T12:00:00-03:00')

    await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)

    expect(await screen.findByRole('header', { name: 'Saída Manaus' })).toBeOnTheScreen()
    expect(screen.queryByText('HOJE')).toBeNull()
    expect(screen.queryByLabelText(/^Agora, /)).toBeNull()
  })
})

describe('the Timeline without a connection', () => {
  it('keeps the last read, says when it is from and reads again on "Tentar de novo"', async () => {
    const { client } = await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)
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
    const { client } = await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)
    expect(await screen.findByText('Saída Manaus')).toBeOnTheScreen()

    jest.spyOn(scheduleRepository, 'get').mockRejectedValue(internalError())
    await act(() => client.refetchQueries({ queryKey: ['events', MANAUS, 'schedule'] }))

    expect(await screen.findByText('Não foi possível atualizar')).toBeOnTheScreen()
    expect(screen.queryByText('Sem conexão')).toBeNull()
  })
})
