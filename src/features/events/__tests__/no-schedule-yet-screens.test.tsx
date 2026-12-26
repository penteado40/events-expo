import { fireEvent, screen } from '@testing-library/react-native'

import { scheduleRepository } from '../api'
import { EventScreen } from '../components/event-screen'
import { TimelineScreen } from '../components/timeline-screen'
import type { EventItem } from '../schemas'
import { renderAs } from './render-as'
import { setToday } from './set-today'

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() }
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }))

const OWNER = 2
const LU = 5
/** Published, everyone goes, and nothing in its schedule. */
const ENSAIO_GERAL = 6
const MANAUS = 3
const FESTIVAL_CANCELLED = 5
const TITLE = 'A programação ainda não saiu'
const FINISHED_TITLE = 'Este Event terminou'
/** The drawing is hidden from screen readers. */
const isDrawn = () =>
  screen.queryByTestId('timeline-to-fill', { includeHiddenElements: true }) !== null
const TIMES = 'Cada hora é a do lugar onde o item acontece'

beforeEach(() => {
  mockRouter.push.mockClear()
  setToday('2026-11-01T12:00:00-03:00')
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('a published Event with no items for the Participant', () => {
  it.each([
    ['Summary', <EventScreen key="summary" eventId={ENSAIO_GERAL} />],
    ['Timeline', <TimelineScreen key="timeline" eventId={ENSAIO_GERAL} />],
  ])('says on the %s that the schedule is not out yet, not an error', async (_, ui) => {
    await renderAs(LU, ui)

    expect(await screen.findByRole('header', { name: TITLE })).toBeOnTheScreen()
    expect(
      screen.getByText('Quando a produção publicar os itens, eles aparecem aqui.'),
    ).toBeOnTheScreen()
    expect(isDrawn()).toBe(true)
    expect(screen.queryByText(/Nada no Resumo|Nenhum item ainda/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull()
  })

  it.each([
    ['Summary', <EventScreen key="summary" eventId={ENSAIO_GERAL} />],
    ['Timeline', <TimelineScreen key="timeline" eventId={ENSAIO_GERAL} />],
  ])('says on the %s of a Finished event that it ended, promising nothing', async (_, ui) => {
    // Just past midnight in the Event's timezone.
    setToday('2026-11-06T00:01:00-03:00')
    await renderAs(LU, ui)

    expect(await screen.findByRole('header', { name: FINISHED_TITLE })).toBeOnTheScreen()
    expect(screen.getByText('Não teve programação para você')).toBeOnTheScreen()
    expect(screen.queryByText(TITLE)).toBeNull()
    expect(screen.queryByText(/Quando a produção publicar/)).toBeNull()
    expect(isDrawn()).toBe(false)
  })

  it("is not Finished while its last day lasts in the Event's timezone", async () => {
    // Already the 6th in UTC.
    setToday('2026-11-05T23:59:00-03:00')
    await renderAs(LU, <EventScreen eventId={ENSAIO_GERAL} />)

    expect(await screen.findByRole('header', { name: TITLE })).toBeOnTheScreen()
    expect(screen.getByText('VOCÊ VAI')).toBeOnTheScreen()
    expect(screen.queryByText('ENCERRADO')).toBeNull()
  })

  it.each([
    ['Participant', LU, TITLE],
    ['Owner', OWNER, /Nenhum item ainda/],
  ])('does not explain the times of an empty Timeline to the %s', async (_, user, empty) => {
    await renderAs(user, <TimelineScreen eventId={ENSAIO_GERAL} />)

    expect(await screen.findByText(empty)).toBeOnTheScreen()
    expect(screen.queryByText(TIMES)).toBeNull()
  })

  it.each([
    ['is taller', 'without items', ENSAIO_GERAL, '2026-11-06T00:01:00-03:00', 52],
    ['stays as it was', 'without items', ENSAIO_GERAL, '2026-11-05T23:59:00-03:00', 8],
    ['stays as it was', 'of a Cancelled one', FESTIVAL_CANCELLED, '2026-11-29T12:00:00-03:00', 8],
    ['stays as it was', 'with items', MANAUS, '2026-11-23T00:01:00-04:00', 8],
  ])('the header %s on a Timeline %s (Event %i at %s)', async (_, __, eventId, now, paddingTop) => {
    setToday(now)
    await renderAs(LU, <TimelineScreen eventId={eventId} />)

    // No status bar here, as on the web: the frame's 44 only where the header has just the name.
    expect(await screen.findByTestId('timeline-header')).toHaveStyle({ paddingTop })
  })

  it('explains the times once there are items', async () => {
    await renderAs(LU, <TimelineScreen eventId={MANAUS} />)

    expect(await screen.findByText(TIMES)).toBeOnTheScreen()
  })

  it('still says they go, where and when, and leads to who goes', async () => {
    await renderAs(LU, <EventScreen eventId={ENSAIO_GERAL} />)

    await screen.findByRole('header', { name: TITLE })
    expect(screen.getByText('VOCÊ VAI')).toBeOnTheScreen()
    expect(screen.getByText('Sede · qui., 5 de nov.')).toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('tab', { name: 'Pessoas' }))
    expect(mockRouter.push).toHaveBeenCalledWith(`/events/${ENSAIO_GERAL}/participants`)
  })

  it('does not say so to who had an item and left it: the Timeline has its ghost', async () => {
    const left: EventItem = {
      id: 90,
      name: 'Desmontagem',
      when: null,
      place: null,
      state: 'PUBLISHED',
      highlight: false,
      fields: [],
      audience: { kind: 'ALL' },
      updatedAt: '2026-10-20T12:00:00.000Z',
      updatedBy: null,
      marks: [],
    }
    jest
      .spyOn(scheduleRepository, 'get')
      .mockResolvedValue({ marks: [], generalInfo: [], timeline: [], removed: [left] })
    await renderAs(LU, <EventScreen eventId={ENSAIO_GERAL} />)

    expect(await screen.findByText(/A programação inteira está na Timeline/)).toBeOnTheScreen()
    expect(screen.queryByText(TITLE)).toBeNull()
  })

  it('leaves the Owner their own empty Timeline, with "+ Item"', async () => {
    await renderAs(OWNER, <TimelineScreen eventId={ENSAIO_GERAL} />)

    expect(await screen.findByText(/Toque em \+ Item para começar/)).toBeOnTheScreen()
    expect(screen.queryByText(TITLE)).toBeNull()
  })
})
