import type { Period } from '@/shared/domain/local-dates'

import type { EventItem, Schedule } from '../schemas'
import { changeCount, eventSince, itemSince } from '../since-last-visit'

const MANAUS_TZ = 'America/Manaus'

function passagem(extra: Partial<EventItem> = {}): EventItem {
  return {
    id: 6,
    name: 'Passagem de som',
    when: { date: '2026-11-21', time: '16:00', timezone: MANAUS_TZ },
    place: { name: 'Teatro Amazonas', timezone: null },
    state: 'PUBLISHED',
    highlight: false,
    fields: [],
    audience: { kind: 'ALL' },
    updatedAt: null,
    updatedBy: null,
    ...extra,
  }
}

describe('itemSince: an item since the last visit', () => {
  it('is unmarked with nothing seen, or nothing different from what was seen', () => {
    expect(itemSince(passagem())).toBeNull()
    expect(
      itemSince(
        passagem({
          seen: {
            name: 'Passagem de som',
            when: { date: '2026-11-21', time: '16:00', timezone: MANAUS_TZ },
            place: 'Teatro Amazonas',
          },
        }),
      ),
    ).toBeNull()
  })

  it('strikes the old time beside the new one: "15:00" then "16:00"', () => {
    const since = itemSince(
      passagem({ seen: { when: { date: '2026-11-21', time: '15:00', timezone: MANAUS_TZ } } }),
    )

    expect(since).toEqual({ kind: 'changed', time: '15:00' })
  })

  it('strikes the old day with the time when the day changed, "a definir" for an untimed one', () => {
    expect(
      itemSince(
        passagem({ seen: { when: { date: '2026-11-20', time: '16:00', timezone: MANAUS_TZ } } }),
      ),
    ).toEqual({ kind: 'changed', time: 'Sex 20 · 16:00' })
    expect(
      itemSince(
        passagem({ seen: { when: { date: '2026-11-21', time: null, timezone: MANAUS_TZ } } }),
      ),
    ).toEqual({ kind: 'changed', time: 'a definir' })
  })

  it('strikes the old name and the old place', () => {
    expect(itemSince(passagem({ seen: { name: 'Passagem', place: 'Sede' } }))).toEqual({
      kind: 'changed',
      name: 'Passagem',
      place: 'Sede',
    })
  })

  it('is changed by a Field changed, with nothing struck in the header', () => {
    const obs = { id: 1, type: 'TEXT' as const, name: 'Obs', value: 'novo', highlight: false }

    expect(
      itemSince(passagem({ fields: [obs], seen: { fields: [{ id: 1, value: 'antigo' }] } })),
    ).toEqual({ kind: 'changed' })
    expect(
      itemSince(passagem({ fields: [obs], seen: { fields: [{ id: 1, value: 'novo' }] } })),
    ).toBeNull()
  })

  it('is changed when someone joined or left a Field of people, not when only the order moved', () => {
    const car = {
      id: 3,
      type: 'PEOPLE' as const,
      name: 'Carro 1 - EC',
      highlight: false,
      personalNotesVisibility: 'PRIVATE' as const,
      people: [
        { userId: 3, name: 'Matias', personalNote: null, outOfEvent: false },
        { userId: 5, name: 'Lu', personalNote: null, outOfEvent: false },
      ],
    }
    const seen = (people: { userId: number; name: string }[]) =>
      itemSince(passagem({ fields: [car], seen: { fields: [{ id: 3, people }] } }))

    expect(
      seen([
        { userId: 3, name: 'Matias' },
        { userId: 4, name: 'Jacque' },
      ]),
    ).toEqual({
      kind: 'changed',
    })
    expect(
      seen([
        { userId: 5, name: 'Lu' },
        { userId: 3, name: 'Matias' },
      ]),
    ).toBeNull()
  })

  it('is only new when it started reaching the person, or was a Draft: never struck', () => {
    const fromDraft = passagem({
      isNew: true,
      seen: { when: { date: '2026-11-21', time: '15:00', timezone: MANAUS_TZ } },
    })

    expect(itemSince(passagem({ isNew: true }))).toEqual({ kind: 'new' })
    expect(itemSince(fromDraft)).toEqual({ kind: 'new' })
  })
})

describe('changeCount: "3 mudanças" since the last visit', () => {
  const saidaManaus: Period = {
    startDate: '2026-11-20',
    endDate: '2026-11-22',
    timezone: MANAUS_TZ,
  }
  const changed = passagem({
    seen: { when: { date: '2026-11-21', time: '15:00', timezone: MANAUS_TZ } },
  })
  const novo = passagem({ id: 8, name: 'Translado de volta', isNew: true })
  const ghost = passagem({ id: 9, name: 'Desmontagem' })

  it('counts each item changed, new or gone, and where and when of the Event once', () => {
    const schedule: Schedule = {
      generalInfo: [passagem({ id: 1, when: null, seen: { name: 'O que levar' } })],
      timeline: [{ date: '2026-11-21', items: [changed, novo, passagem({ id: 7 })] }],
      removed: [ghost],
      eventSeen: { place: 'Manaus', period: { ...saidaManaus, startDate: '2026-11-19' } },
    }

    expect(changeCount(schedule)).toBe(5)
  })

  it('is zero with nothing since, and does not count a change undone', () => {
    const undone = passagem({
      seen: { when: { date: '2026-11-21', time: '16:00', timezone: MANAUS_TZ } },
    })

    expect(
      changeCount({ generalInfo: [], timeline: [{ date: '2026-11-21', items: [undone] }] }),
    ).toBe(0)
  })
})

describe('eventSince: where and when of the Event struck (story 25)', () => {
  const event = {
    place: 'Manaus, AM',
    period: { startDate: '2026-11-20', endDate: '2026-11-22', timezone: MANAUS_TZ },
  }

  it('gives the place and the period seen last, as they read, where they differ', () => {
    const schedule: Schedule = {
      generalInfo: [],
      timeline: [],
      eventSeen: {
        place: 'Belém, PA',
        period: { startDate: '2026-11-13', endDate: '2026-11-15', timezone: MANAUS_TZ },
      },
    }

    expect(eventSince(event, schedule)).toEqual({ place: 'Belém, PA', period: '13 a 15 de nov.' })
  })

  it('gives nothing where nothing differs', () => {
    expect(eventSince(event, { generalInfo: [], timeline: [] })).toEqual({})
    expect(eventSince(event, { generalInfo: [], timeline: [], eventSeen: event })).toEqual({})
  })
})
