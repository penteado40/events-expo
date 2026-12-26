import type { Period } from '@/shared/domain/local-dates'

import type { EventItem, EventMark, ItemMark, MarkedField, Schedule } from '../schemas'
import { changeCount, eventSince, itemSince } from '../since-last-seen'

const MANAUS_TZ = 'America/Manaus'
const SAO_PAULO_TZ = 'America/Sao_Paulo'

const saidaManaus: { place: string; period: Period } = {
  place: 'Manaus, AM',
  period: { startDate: '2026-11-20', endDate: '2026-11-22', timezone: MANAUS_TZ },
}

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
    marks: [],
    ...extra,
  }
}

const since = (marks: ItemMark[], extra: Partial<EventItem> = {}) =>
  itemSince(passagem({ marks, ...extra }), MANAUS_TZ)

const scheduleOf = (items: EventItem[], marks: EventMark[] = []): Schedule => ({
  generalInfo: [],
  timeline: [{ date: '2026-11-21', items }],
  marks,
})

describe('itemSince: an item since the Last seen', () => {
  it('is unmarked with no marks', () => {
    expect(since([])).toBeNull()
  })

  it('strikes the old time beside the new one: "15:00" then "16:00"', () => {
    expect(since([{ attribute: 'time', before: '15:00', after: '16:00' }])).toEqual({
      kind: 'changed',
      time: '15:00',
    })
  })

  it('strikes "a definir" when the item had no time', () => {
    expect(since([{ attribute: 'time', before: null, after: '16:00' }])).toEqual({
      kind: 'changed',
      time: 'a definir',
    })
  })

  it('strikes the old day with the time it had then, the same one when only the day changed', () => {
    const day: ItemMark = { attribute: 'date', before: '2026-11-20', after: '2026-11-21' }

    expect(since([day])).toEqual({ kind: 'changed', time: 'Sex 20 · 16:00' })
    expect(since([day, { attribute: 'time', before: '09:30', after: '16:00' }])).toEqual({
      kind: 'changed',
      time: 'Sex 20 · 09:30',
    })
    expect(since([day, { attribute: 'time', before: null, after: '16:00' }])).toEqual({
      kind: 'changed',
      time: 'Sex 20',
    })
  })

  it('strikes "sem data" for an item that was in the General info', () => {
    expect(
      since([
        { attribute: 'date', before: null, after: '2026-11-21' },
        { attribute: 'time', before: null, after: '16:00' },
      ]),
    ).toEqual({ kind: 'changed', time: 'sem data' })
  })

  it('strikes the old name and the name of the old place', () => {
    expect(
      since([
        { attribute: 'name', before: 'Passagem', after: 'Passagem de som' },
        {
          attribute: 'place',
          before: { name: 'Sede', timezone: null },
          after: { name: 'Teatro Amazonas', timezone: null },
        },
      ]),
    ).toEqual({ kind: 'changed', name: 'Passagem', place: 'Sede' })
  })

  it('strikes the old zone of a place, the Event’s where it had none', () => {
    const teatro = { name: 'Teatro Amazonas', timezone: null }
    const inSaoPaulo = { ...teatro, timezone: SAO_PAULO_TZ }

    expect(since([{ attribute: 'place', before: teatro, after: inSaoPaulo }])).toEqual({
      kind: 'changed',
      zone: 'horário de Manaus',
    })
    expect(since([{ attribute: 'place', before: inSaoPaulo, after: teatro }])).toEqual({
      kind: 'changed',
      zone: 'horário de São Paulo',
    })
  })

  it('is unmarked when only the address of the place changed, which the app does not show', () => {
    const teatro = { name: 'Teatro Amazonas', timezone: null }

    expect(since([{ attribute: 'place', before: teatro, after: teatro }])).toBeNull()
  })

  it('gives the state it had: a Draft published since', () => {
    expect(since([{ attribute: 'state', before: 'DRAFT', after: 'PUBLISHED' }])).toEqual({
      kind: 'changed',
      state: 'DRAFT',
    })
  })

  it('is changed by a Field changed, created or removed, with nothing struck in the header', () => {
    const obs = (value: string): MarkedField => ({ kind: 'TEXT', name: 'Obs', value })
    const field = (before: MarkedField | null, after: MarkedField | null) =>
      since([{ attribute: 'field', fieldId: 1, before, after }])

    expect(field(obs('antigo'), obs('novo'))).toEqual({ kind: 'changed' })
    expect(field(null, obs('novo'))).toEqual({ kind: 'changed' })
    expect(field(obs('antigo'), null)).toEqual({ kind: 'changed' })
  })

  it('is changed when someone joined or left a Field of people, not when only the order moved', () => {
    const car = (...people: [number, string][]): MarkedField => ({
      kind: 'PEOPLE',
      name: 'Carro 1 - EC',
      value: people.map(([userId, name]) => ({ userId, name })),
    })
    const now = car([3, 'Matias'], [5, 'Lu'])
    const seen = (before: MarkedField) =>
      since([{ attribute: 'field', fieldId: 3, before, after: now }])

    expect(seen(car([3, 'Matias'], [4, 'Jacque']))).toEqual({ kind: 'changed' })
    expect(seen(car([5, 'Lu'], [3, 'Matias']))).toBeNull()
  })

  it('is only new when it started reaching the person, or was a Draft: never struck', () => {
    expect(since([], { isNew: true })).toEqual({ kind: 'new' })
    expect(
      since([{ attribute: 'time', before: '15:00', after: '16:00' }], { isNew: true }),
    ).toEqual({ kind: 'new' })
  })
})

describe('changeCount: "3 mudanças" since the Last seen', () => {
  const changed = passagem({ marks: [{ attribute: 'time', before: '15:00', after: '16:00' }] })
  const novo = passagem({ id: 8, name: 'Translado de volta', isNew: true })
  const ghost = passagem({ id: 9, name: 'Desmontagem' })
  const moved: EventMark[] = [
    { attribute: 'place', before: 'Manaus', after: 'Manaus, AM' },
    {
      attribute: 'period',
      before: { ...saidaManaus.period, startDate: '2026-11-19' },
      after: saidaManaus.period,
    },
  ]

  it('counts each item changed, new or gone, and where and when of the Event once', () => {
    const info = passagem({
      id: 1,
      when: null,
      marks: [{ attribute: 'name', before: 'O que levar', after: 'Passagem de som' }],
    })
    const schedule: Schedule = {
      ...scheduleOf([changed, novo, passagem({ id: 7 })], moved),
      generalInfo: [info],
      removed: [ghost],
    }

    expect(changeCount(schedule, saidaManaus)).toBe(5)
  })

  it('is zero with nothing since', () => {
    expect(changeCount(scheduleOf([passagem()]), saidaManaus)).toBe(0)
  })
})

describe('eventSince: where and when of the Event struck (story 25)', () => {
  const sinceMarks = (marks: EventMark[]) => eventSince(saidaManaus, scheduleOf([], marks))

  it('gives the place and the period seen last, as they read', () => {
    expect(
      sinceMarks([
        { attribute: 'place', before: 'Belém, PA', after: 'Manaus, AM' },
        {
          attribute: 'period',
          before: { startDate: '2026-11-13', endDate: '2026-11-15', timezone: MANAUS_TZ },
          after: saidaManaus.period,
        },
      ]),
    ).toEqual({ place: 'Belém, PA', period: '13 a 15 de nov.' })
  })

  it('gives the old zone when the period changed only in it', () => {
    expect(
      sinceMarks([
        {
          attribute: 'period',
          before: { ...saidaManaus.period, timezone: SAO_PAULO_TZ },
          after: saidaManaus.period,
        },
      ]),
    ).toEqual({ timezone: SAO_PAULO_TZ })
  })

  it('gives nothing with no marks, nor where the Event on screen still is as it was seen', () => {
    expect(sinceMarks([])).toEqual({})
    expect(sinceMarks([{ attribute: 'place', before: 'Manaus, AM', after: 'Belém, PA' }])).toEqual(
      {},
    )
  })
})
