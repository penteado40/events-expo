import type { Event } from '../api'
import { eventDay, nowView, participationToLookUp, startingToday, startsIn } from '../now-view'
import type { ItemLine } from '../schedule-lines'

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

describe('nowView', () => {
  const ids = (view: ReturnType<typeof nowView>) =>
    view.kind === 'happening'
      ? view.events.map((e) => e.id)
      : view.kind === 'next'
        ? [view.event.id]
        : []

  it('is the Event happening today', () => {
    const next = event(1, ['2026-11-05', '2026-11-05'])
    const now = event(2, ['2026-10-29', '2026-10-31'])
    const view = nowView([next, now], NOW)
    expect(view.kind).toBe('happening')
    expect(ids(view)).toEqual([2])
  })

  it('is every Event happening today, by start date', () => {
    const later = event(1, ['2026-10-31', '2026-11-01'])
    const sooner = event(2, ['2026-10-30', '2026-10-31'])
    const view = nowView([later, sooner, event(3, ['2026-11-05', '2026-11-05'])], NOW)
    expect(view.kind).toBe('happening')
    expect(ids(view)).toEqual([2, 1])
  })

  it('is only the first next one the person goes to when none is happening', () => {
    const later = event(1, ['2026-11-20', '2026-11-22'])
    const sooner = event(2, ['2026-11-05', '2026-11-05'])
    const view = nowView([later, sooner], NOW)
    expect(view.kind).toBe('next')
    expect(ids(view)).toEqual([2])
  })

  describe('an Event starting today', () => {
    const today = event(1, ['2026-10-31', '2026-11-01'])
    /** The person's first item of the Event, at a time in São Paulo on 31 Oct. */
    const first = (time: string) =>
      new Map([
        [
          1,
          {
            time,
            item: { when: { date: '2026-10-31', time, timezone: 'America/Sao_Paulo' } },
          } as ItemLine,
        ],
      ])

    it('is the next one, with its start time, until its first item', () => {
      expect(nowView([today], NOW, first('19:00'))).toEqual({
        kind: 'next',
        event: today,
        startsAt: '19:00',
      })
    })

    it('is happening once its first item has come', () => {
      expect(nowView([today], NOW, first('10:00')).kind).toBe('happening')
    })

    it('is happening when no item of it has a time for the person', () => {
      expect(nowView([today], NOW, new Map([[1, null]])).kind).toBe('happening')
    })

    it('comes before a later Event as the next one', () => {
      const later = event(2, ['2026-11-05', '2026-11-05'])
      const view = nowView([later, today], NOW, first('19:00'))
      expect(view.kind === 'next' && view.event.id).toBe(1)
    })

    it('leaves another Event happening as the scene', () => {
      const happening = event(2, ['2026-10-30', '2026-10-31'])
      const view = nowView([today, happening], NOW, first('19:00'))
      expect(ids(view)).toEqual([2])
    })
  })

  it('reads "today" in the Event timezone, not the device one', () => {
    // 31 Oct 23:30 in Vitória is already 1 Nov in UTC+14; the Event's own day decides.
    const late = new Date('2026-10-31T23:30:00-03:00')
    const manaus = event(1, ['2026-10-31', '2026-10-31'], {
      period: { startDate: '2026-10-31', endDate: '2026-10-31', timezone: 'America/Manaus' },
    })
    expect(nowView([manaus], late).kind).toBe('happening')
  })

  it.each([
    ['one the person does not go to', { isParticipant: false }],
    ['one whose participation the list does not say', { isParticipant: null }],
    ['a Cancelled one', { cancelled: true }],
    ['a Draft', { state: 'DRAFT' as const }],
  ])('skips %s', (_, extra) => {
    expect(nowView([event(1, ['2026-10-31', '2026-10-31'], extra)], NOW)).toEqual({ kind: 'none' })
  })

  it('skips a Finished event', () => {
    expect(nowView([event(1, ['2026-10-10', '2026-10-10'])], NOW)).toEqual({ kind: 'none' })
  })

  it('is none without Events', () => {
    expect(nowView([], NOW)).toEqual({ kind: 'none' })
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

describe('startsIn', () => {
  it('says the time of an Event starting today', () => {
    expect(startsIn(event(1, ['2026-10-31', '2026-10-31']), NOW, '19:00')).toBe(
      'Começa hoje às 19:00',
    )
  })

  it.each([
    ['2026-11-03', 'Começa em 3 dias'],
    ['2026-11-01', 'Começa amanhã'],
    ['2026-12-31', 'Começa em 61 dias'],
  ])('counts the days to %s in the Event timezone', (start, label) => {
    expect(startsIn(event(1, [start, start]), NOW)).toBe(label)
  })

  it('counts from the Event day, not the device one', () => {
    // 31 Oct 23:30 in Vitória is 31 Oct 22:30 in Manaus: 1 Nov is still tomorrow there.
    const late = new Date('2026-10-31T23:30:00-03:00')
    const manaus = event(1, ['2026-11-01', '2026-11-01'], {
      period: { startDate: '2026-11-01', endDate: '2026-11-01', timezone: 'America/Manaus' },
    })
    expect(startsIn(manaus, late)).toBe('Começa amanhã')
  })
})

describe('eventDay', () => {
  it('is which day of the Event today is, in its timezone', () => {
    expect(eventDay(event(1, ['2026-10-30', '2026-11-01']), NOW)).toEqual({ day: 2, days: 3 })
  })
})

describe('startingToday', () => {
  it('is the Events the person goes to whose first day is today, in their timezone', () => {
    const events = [
      event(1, ['2026-10-31', '2026-11-01']),
      event(2, ['2026-10-30', '2026-10-31']),
      event(3, ['2026-10-31', '2026-10-31'], { isParticipant: false }),
    ]
    expect(startingToday(events, NOW).map((e) => e.id)).toEqual([1])
  })
})
