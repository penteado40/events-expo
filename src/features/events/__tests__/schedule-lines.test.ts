import type { Period } from '@/shared/domain/local-dates'

import type { EventItem, ItemPlace, Schedule } from '../schemas'
import { spokenLine } from '../since-last-seen'
import { assembleSchedule } from '../schedule-lines'

const MANAUS_TZ = 'America/Manaus'
const SAO_PAULO_TZ = 'America/Sao_Paulo'
const saidaManaus: Period = {
  startDate: '2026-11-20',
  endDate: '2026-11-22',
  timezone: MANAUS_TZ,
}

let nextId = 1
function item(
  name: string,
  [date, time]: [string | null, string | null] = [null, null],
  place: ItemPlace | null = null,
): EventItem {
  const when = date === null ? null : { date, time, timezone: place?.timezone ?? MANAUS_TZ }
  return {
    id: nextId++,
    name,
    when,
    place,
    state: 'PUBLISHED',
    highlight: false,
    fields: [],
    audience: { kind: 'ALL' },
    updatedAt: null,
    updatedBy: null,
    marks: [],
  }
}

const vitoria: ItemPlace = { name: 'Vitória', timezone: SAO_PAULO_TZ }
const teatro: ItemPlace = { name: 'Teatro Amazonas', timezone: null }

const oQueLevar = item('O que levar')
const saida = item('Saída da sede', ['2026-11-20', '05:30'], vitoria)
const checkIn = item('Check-in', ['2026-11-20', '14:30'])
const show = item('Show', ['2026-11-21', '19:00'], teatro)
const passagem = item('Passagem de som', ['2026-11-21', '16:00'], teatro)
const almoco = item('Almoço', ['2026-11-21', null])
const translado = item('Translado de volta', ['2026-11-22', '00:40'])
const checkOut = item('Check-out', ['2026-11-22', '11:00'])
const tecnica = item('Técnica viaja antes', ['2026-11-19', null])

/** The Manaus scenario as the API sends it: the days and their order already right. */
const manausSchedule: Schedule = {
  marks: [],
  generalInfo: [oQueLevar],
  timeline: [
    { date: '2026-11-19', items: [tecnica] },
    { date: '2026-11-20', items: [saida, checkIn] },
    { date: '2026-11-21', items: [almoco, passagem, show] },
    { date: '2026-11-22', items: [translado, checkOut] },
  ],
}

const names = (lines: { name: string }[]) => lines.map((l) => l.name)

describe('assembleSchedule', () => {
  it('keeps the General info apart, in the production order', () => {
    const lines = assembleSchedule(manausSchedule, saidaManaus)

    expect(names(lines.generalInfo)).toEqual(['O que levar'])
    expect(lines.generalInfo[0]).toMatchObject({ time: null, timezoneLabel: null })
  })

  it('heads each day and puts the 00:40 transfer on Sunday, the calendar day', () => {
    const lines = assembleSchedule(manausSchedule, saidaManaus)

    expect(lines.days.map((d) => d.heading)).toEqual(['Qui 19', 'Sex 20', 'Sáb 21', 'Dom 22'])
    expect(names(lines.days[3].items)).toEqual(['Translado de volta', 'Check-out'])
    expect(lines.days[3].items[0].time).toBe('00:40')
  })

  it('shows the eve on the eve, marked outside the period; the days of the period are not', () => {
    const lines = assembleSchedule(manausSchedule, saidaManaus)

    expect(lines.days[0]).toMatchObject({ date: '2026-11-19', outsidePeriod: true })
    expect(names(lines.days[0].items)).toEqual(['Técnica viaja antes'])
    expect(lines.days.slice(1).map((d) => d.outsidePeriod)).toEqual([false, false, false])
  })

  it('puts the untimed ("a definir") before the timed, then by time, whatever order it gets', () => {
    const shuffled: Schedule = {
      marks: [],
      generalInfo: [],
      timeline: [{ date: '2026-11-21', items: [show, passagem, almoco] }],
    }

    const [day] = assembleSchedule(shuffled, saidaManaus).days

    expect(names(day.items)).toEqual(['Almoço', 'Passagem de som', 'Show'])
    expect(day.items.map((i) => i.time)).toEqual([null, '16:00', '19:00'])
  })

  it('keeps the order it gets for items at the same time, and among the untimed', () => {
    const lunch = item('Almoço da banda', ['2026-11-21', null])
    const soundA = item('Som A', ['2026-11-21', '16:00'])
    const soundB = item('Som B', ['2026-11-21', '16:00'])
    const tied: Schedule = {
      marks: [],
      generalInfo: [],
      timeline: [{ date: '2026-11-21', items: [soundB, almoco, soundA, lunch] }],
    }

    const [day] = assembleSchedule(tied, saidaManaus).days

    expect(names(day.items)).toEqual(['Almoço', 'Almoço da banda', 'Som B', 'Som A'])
  })

  it('orders the days by date and places each item on its own date', () => {
    const misplaced: Schedule = {
      marks: [],
      generalInfo: [],
      timeline: [
        { date: '2026-11-22', items: [translado] },
        { date: '2026-11-19', items: [tecnica] },
      ],
    }

    const lines = assembleSchedule(misplaced, saidaManaus)

    expect(lines.days.map((d) => d.date)).toEqual(['2026-11-19', '2026-11-22'])
  })

  it("labels a time in a timezone other than the Event's with the zone's city, never the place", () => {
    const lines = assembleSchedule(manausSchedule, saidaManaus)
    const [departure, hotel] = lines.days[1].items

    expect(departure).toMatchObject({
      time: '05:30',
      timezoneLabel: 'horário de São Paulo',
      where: [
        { name: null, value: 'Vitória', was: null },
        { name: null, value: 'horário de São Paulo', was: null },
      ],
    })
    expect(hotel.timezoneLabel).toBeNull()
  })

  it('names the zone by its city when the place has no name either', () => {
    const bh = item('Ensaio', ['2026-11-21', '10:00'], { name: null, timezone: SAO_PAULO_TZ })

    const [day] = assembleSchedule(
      { marks: [], generalInfo: [], timeline: [{ date: '2026-11-21', items: [bh] }] },
      saidaManaus,
    ).days

    expect(day.items[0]).toMatchObject({
      timezoneLabel: 'horário de São Paulo',
      where: [{ name: null, value: 'horário de São Paulo', was: null }],
    })
  })

  it('details an item by its place, and gives no label to an untimed one in another zone', () => {
    const lines = assembleSchedule(manausSchedule, saidaManaus)
    const away = item('Folga', ['2026-11-21', null], vitoria)
    const [day] = assembleSchedule(
      { marks: [], generalInfo: [], timeline: [{ date: '2026-11-21', items: [away] }] },
      saidaManaus,
    ).days

    expect(lines.days[2].items[1].where.map((w) => w.value)).toEqual(['Teatro Amazonas'])
    expect(lines.days[2].items[0].where).toEqual([])
    expect(day.items[0]).toMatchObject({
      timezoneLabel: null,
      where: [{ name: null, value: 'Vitória', was: null }],
    })
  })

  it('keeps the item itself on each line, for editing', () => {
    const lines = assembleSchedule(manausSchedule, saidaManaus)

    expect(lines.days[2].items[1].item).toBe(passagem)
  })

  it('gives each line the state of its item: Draft, published or Cancelled, in its place', () => {
    const draft = { ...item('Ensaio no hotel', ['2026-11-21', '11:00']), state: 'DRAFT' as const }
    const cancelled = {
      ...item('Entrevista', ['2026-11-21', '10:00']),
      state: 'CANCELLED' as const,
    }
    const schedule = {
      marks: [],
      generalInfo: [],
      timeline: [{ date: '2026-11-21', items: [cancelled, draft, show] }],
    }

    const [day] = assembleSchedule(schedule, saidaManaus).days

    expect(day.items.map((l) => [l.name, l.state])).toEqual([
      ['Entrevista', 'CANCELLED'],
      ['Ensaio no hotel', 'DRAFT'],
      ['Show', 'PUBLISHED'],
    ])
  })

  it('is empty when there is no item', () => {
    expect(assembleSchedule({ marks: [], generalInfo: [], timeline: [] }, saidaManaus)).toEqual({
      generalInfo: [],
      days: [],
      isEmpty: true,
    })
    expect(assembleSchedule(manausSchedule, saidaManaus).isEmpty).toBe(false)
  })
})

describe('assembleSchedule since the Last seen', () => {
  it('marks a place given to an item that had none, with nothing struck', () => {
    const given = {
      ...item('Lanche', ['2026-11-21', '17:00'], teatro),
      marks: [{ attribute: 'place' as const, before: null, after: teatro }],
    }
    const day = { date: '2026-11-21', items: [given] }

    const [line] = assembleSchedule({ marks: [], generalInfo: [], timeline: [day] }, saidaManaus)
      .days[0].items

    expect(line.where).toEqual([{ name: null, value: 'Teatro Amazonas', was: '' }])
    expect(spokenLine(line.where)).toBe('Teatro Amazonas')
  })

  it('does not mark a zone changed in an item with no time: it shows none', () => {
    const untimed = {
      ...item('Almoço', ['2026-11-21', null], vitoria),
      marks: [
        { attribute: 'place' as const, before: { ...vitoria, timezone: null }, after: vitoria },
      ],
    }
    const day = { date: '2026-11-21', items: [untimed] }

    const lines = assembleSchedule({ marks: [], generalInfo: [], timeline: [day] }, saidaManaus)

    expect(lines.days[0].items[0].since).toBeNull()
  })

  const changed = {
    ...item('Passagem de som', ['2026-11-21', '16:00'], teatro),
    marks: [{ attribute: 'time' as const, before: '15:00', after: '16:00' }],
  }
  const novo = { ...item('Translado de volta', ['2026-11-22', '00:40']), isNew: true }
  const desmontagem = item('Desmontagem', ['2026-11-21', '21:30'], teatro)
  const schedule: Schedule = {
    marks: [],
    generalInfo: [],
    timeline: [
      { date: '2026-11-21', items: [show, changed] },
      { date: '2026-11-22', items: [novo] },
    ],
    removed: [desmontagem],
  }

  it('marks each line: struck time, new, or nothing', () => {
    const { days } = assembleSchedule(schedule, saidaManaus)

    expect(days.flatMap((d) => d.items.map((l) => [l.name, l.since]))).toEqual([
      ['Passagem de som', { kind: 'changed', time: '15:00' }],
      ['Show', null],
      ['Translado de volta', { kind: 'new' }],
    ])
  })

  it('leaves the ghosts out unless asked, then puts each on its own day by its time', () => {
    const asked = assembleSchedule(schedule, saidaManaus, { withRemoved: true })

    expect(names(assembleSchedule(schedule, saidaManaus).days[0].items)).toEqual([
      'Passagem de som',
      'Show',
    ])
    expect(asked.days[0].items.map((l) => [l.name, l.since])).toEqual([
      ['Passagem de som', { kind: 'changed', time: '15:00' }],
      ['Show', null],
      ['Desmontagem', { kind: 'removed' }],
    ])
  })

  it('gives a ghost a day of its own, and is not empty with only a ghost', () => {
    const onlyGhost = { marks: [], generalInfo: [], timeline: [], removed: [tecnica] }

    const lines = assembleSchedule(onlyGhost, saidaManaus, { withRemoved: true })

    expect(lines.days.map((d) => [d.date, names(d.items)])).toEqual([
      ['2026-11-19', ['Técnica viaja antes']],
    ])
    expect(lines.isEmpty).toBe(false)
  })
})
