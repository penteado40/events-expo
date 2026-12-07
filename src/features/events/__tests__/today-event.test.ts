import type { Event } from '../api'
import { participationToLookUp, todayEvent } from '../today-event'

/** Saturday, 31 Oct 2026, noon in Vitória. */
const NOW = new Date('2026-10-31T12:00:00-03:00')

function event(id: number, dates: [string, string], extra: Partial<Event> = {}): Event {
  return {
    id,
    groupId: 1,
    name: `Event ${id}`,
    place: 'Vitória, ES',
    period: { startDate: dates[0], endDate: dates[1], timezone: 'America/Sao_Paulo' },
    state: 'PUBLISHED',
    cancelled: false,
    isParticipant: true,
    ...extra,
  }
}

describe('todayEvent', () => {
  it('is the Event happening today', () => {
    const next = event(1, ['2026-11-05', '2026-11-05'])
    const now = event(2, ['2026-10-29', '2026-10-31'])
    expect(todayEvent([next, now], NOW)?.id).toBe(2)
  })

  it('is the next one the person goes to when none is happening', () => {
    const later = event(1, ['2026-11-20', '2026-11-22'])
    const sooner = event(2, ['2026-11-05', '2026-11-05'])
    expect(todayEvent([later, sooner], NOW)?.id).toBe(2)
  })

  it('reads "today" in the Event timezone, not the device one', () => {
    // 31 Oct 23:30 in Vitória is already 1 Nov in UTC+14; the Event's own day decides.
    const late = new Date('2026-10-31T23:30:00-03:00')
    const manaus = event(1, ['2026-10-31', '2026-10-31'], {
      period: { startDate: '2026-10-31', endDate: '2026-10-31', timezone: 'America/Manaus' },
    })
    expect(todayEvent([manaus], late)?.id).toBe(1)
  })

  it.each([
    ['one the person does not go to', { isParticipant: false }],
    ['a Cancelled one', { cancelled: true }],
    ['a Draft', { state: 'DRAFT' as const }],
  ])('skips %s', (_, extra) => {
    expect(todayEvent([event(1, ['2026-10-31', '2026-10-31'], extra)], NOW)).toBeNull()
  })

  it('does not take one whose participation the list does not say', () => {
    expect(
      todayEvent([event(1, ['2026-10-31', '2026-10-31'], { isParticipant: null })], NOW),
    ).toBeNull()
  })

  it('skips a Finished event', () => {
    expect(todayEvent([event(1, ['2026-10-10', '2026-10-10'])], NOW)).toBeNull()
  })

  it('is null without Events', () => {
    expect(todayEvent([], NOW)).toBeNull()
  })
})

describe('participationToLookUp', () => {
  const unknown = (id: number, start: string, extra: Partial<Event> = {}) =>
    event(id, [start, start], { isParticipant: null, ...extra })

  it('is the Events the list does not say, soonest first, at most five', () => {
    const events = [8, 7, 6, 5, 4, 3, 2].map((d) => unknown(d, `2026-11-0${d}`))
    expect(participationToLookUp(events, NOW).map((e) => e.id)).toEqual([2, 3, 4, 5, 6])
  })

  it('leaves out what is known, Cancelled, in Draft or Finished', () => {
    const events = [
      event(1, ['2026-11-01', '2026-11-01']),
      unknown(2, '2026-11-02', { cancelled: true }),
      unknown(3, '2026-11-03', { state: 'DRAFT' }),
      unknown(4, '2026-10-10'),
      unknown(5, '2026-11-05'),
    ]
    expect(participationToLookUp(events, NOW).map((e) => e.id)).toEqual([5])
  })
})
