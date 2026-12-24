import { fireEvent, screen } from '@testing-library/react-native'

import { scheduleRepository } from '../api'
import { EventScreen } from '../components/event-screen'
import { TimelineScreen } from '../components/timeline-screen'
import type { EventItem } from '../schemas'
import { renderAs } from './render-as'

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() }
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }))

const OWNER = 2
const LU = 5
/** Published, everyone goes, and nothing in its schedule. */
const ENSAIO_GERAL = 6
const TITLE = 'A programação ainda não saiu'

beforeEach(() => mockRouter.push.mockClear())
afterEach(() => jest.restoreAllMocks())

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
    expect(screen.queryByText(/Nada no Resumo|Nenhum item ainda/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull()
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
    }
    jest
      .spyOn(scheduleRepository, 'get')
      .mockResolvedValue({ generalInfo: [], timeline: [], removed: [left] })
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
