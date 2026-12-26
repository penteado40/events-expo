import type { Period } from '@/shared/domain/local-dates'

import {
  firstItemFor,
  itemsForYou,
  nextItemFor,
  personalItem,
  removedFieldSpoken,
  summaryCards,
} from '../personal-schedule'
import { spokenText } from '../since-last-seen'
import type {
  EventItem,
  ItemField,
  ItemMark,
  MarkedField,
  MarkedPerson,
  PeopleField,
  Schedule,
} from '../schemas'

const LU = 5
const MATIAS = 3
const JACQUE = 4
const BRUNO = 2
const MANAUS_TZ = 'America/Manaus'
const saidaManaus: Period = { startDate: '2026-11-20', endDate: '2026-11-22', timezone: MANAUS_TZ }

function item(
  id: number,
  name: string,
  date: string | null,
  time: string | null,
  fields: ItemField[] = [],
): EventItem {
  return {
    id,
    name,
    when: date === null ? null : { date, time, timezone: MANAUS_TZ },
    place: null,
    state: 'PUBLISHED',
    highlight: false,
    fields,
    audience: { kind: 'ALL' },
    updatedAt: null,
    updatedBy: null,
    marks: [],
  }
}

const person = (userId: number | null, name: string, personalNote: string | null = null) => ({
  userId,
  name,
  personalNote,
  outOfEvent: false,
})

function people(
  id: number,
  name: string,
  members: PeopleField['people'],
  personalNotesVisibility: PeopleField['personalNotesVisibility'] = 'PRIVATE',
  highlight = true,
): PeopleField {
  return { id, type: 'PEOPLE', name, highlight, personalNotesVisibility, people: members }
}

const text = (id: number, name: string, value: string, highlight = false): ItemField => ({
  id,
  type: 'TEXT',
  name,
  value,
  highlight,
})

const quarto101 = people(4, 'Quarto 101', [
  person(LU, 'Lu Andrade', 'Cama extra pedida'),
  person(JACQUE, 'Jacque Moreira', 'Chega depois do show'),
])
const quarto102 = people(
  5,
  'Quarto 102',
  [person(MATIAS, 'Matias Costa', 'Acorda cedo'), person(BRUNO, 'Bruno Reis')],
  'ALL',
)
const carro1 = people(3, 'Carro 1 - EC', [
  person(MATIAS, 'Matias Costa', 'dirigindo'),
  person(LU, 'Lu Andrade'),
  person(null, 'Seu Raimundo'),
])

const checkIn = item(4, 'Check-in · Hotel Taj Mahal', '2026-11-20', '14:30', [
  text(9, 'Obs', 'Café até as 10h'),
  quarto101,
  quarto102,
])
const translado = item(8, 'Translado de volta', '2026-11-22', '00:40', [carro1])

describe('personalItem', () => {
  it('keeps every Field in the production order, the Fields of people only those with the viewer', () => {
    const shown = personalItem(checkIn, LU)

    expect(shown.fields.map((f) => f.name)).toEqual(['Obs', 'Quarto 101'])
    expect(shown.others.map((f) => f.name)).toEqual(['Quarto 102'])
  })

  it('names the viewer\'s own Field of people: "Seu quarto: 101", "Seu carro: Carro 1 - EC"', () => {
    expect(personalItem(checkIn, LU).yours).toEqual(['Seu quarto: 101'])
    expect(personalItem(translado, LU).yours).toEqual(['Seu carro: Carro 1 - EC'])
    expect(personalItem(translado, JACQUE).yours).toEqual([])
  })

  it('puts every Field of people behind "Ver todos" for someone in none of them', () => {
    const shown = personalItem(checkIn, BRUNO + 100)

    expect(shown.fields.map((f) => f.name)).toEqual(['Obs'])
    expect(shown.others.map((f) => f.name)).toEqual(['Quarto 101', 'Quarto 102'])
  })

  it('shows a private Personal note only to its person, saying who else sees it', () => {
    const [, room] = personalItem(checkIn, LU).fields
    const shownPeople = room.kind === 'PEOPLE' ? room.people : []

    expect(shownPeople).toEqual([
      expect.objectContaining({
        name: 'Você',
        isYou: true,
        note: 'Cama extra pedida',
        noteLabel: 'Sua nota · só você e a produção',
      }),
      expect.objectContaining({ name: 'Jacque Moreira', isYou: false, note: null }),
    ])
  })

  it('names the viewer "Você" but keeps their own name for the avatar: "LA", not "VO"', () => {
    const [car] = personalItem(translado, LU).fields
    const you = car.kind === 'PEOPLE' ? car.people.find((p) => p.isYou) : undefined

    expect(you).toEqual(expect.objectContaining({ name: 'Você', avatarName: 'Lu Andrade' }))
  })

  it('shows every note of a Field whose notes are for everyone in the item', () => {
    const [room] = personalItem(checkIn, LU).others

    expect(room.people.map((p) => [p.name, p.note])).toEqual([
      ['Matias Costa', 'Acorda cedo'],
      ['Bruno Reis', null],
    ])
  })

  it('marks a loose name as having no login, and who left the Event as out of it', () => {
    const leaving = item(8, 'Translado de volta', '2026-11-22', '00:40', [
      people(3, 'Carro 1 - EC', [
        person(LU, 'Lu Andrade'),
        person(null, 'Seu Raimundo'),
        { ...person(JACQUE, 'Jacque Moreira'), outOfEvent: true },
      ]),
    ])
    const [car] = personalItem(leaving, LU).fields
    const shownPeople = car.kind === 'PEOPLE' ? car.people : []

    expect(shownPeople.map((p) => [p.name, p.loose, p.outOfEvent])).toEqual([
      ['Você', false, false],
      ['Seu Raimundo', true, false],
      ['Jacque Moreira', false, true],
    ])
  })
})

describe('summaryCards', () => {
  const contatos = item(12, 'Contatos', null, null, [
    text(7, 'Produção', 'Bruno Reis · +55 27 99999-0002', true),
    text(10, 'Outros', 'só na Timeline'),
  ])
  const oQueLevar = item(1, 'O que levar', null, null, [text(11, 'Lista', 'figurino')])
  const passagem = item(6, 'Passagem de som', '2026-11-21', '16:00', [
    text(1, 'Obs', 'Despachar o som às 14h'),
    text(2, 'Contato', 'Técnico do teatro', true),
  ])
  const schedule: Schedule = {
    marks: [],
    generalInfo: [oQueLevar, contatos],
    timeline: [
      { date: '2026-11-20', items: [checkIn] },
      { date: '2026-11-21', items: [passagem] },
      { date: '2026-11-22', items: [translado] },
    ],
  }
  const cards = (viewerId: number) =>
    summaryCards(schedule, saidaManaus, viewerId).map((card) => [
      card.line.name,
      card.highlights.map(spokenText),
    ])

  it('makes a card per item with a Field in Highlight, the General info first, only with those Fields', () => {
    expect(cards(LU)).toEqual([
      ['Contatos', ['Produção: Bruno Reis · +55 27 99999-0002']],
      ['Check-in · Hotel Taj Mahal', ['Seu quarto: 101']],
      ['Passagem de som', ['Contato: Técnico do teatro']],
      ['Translado de volta', ['Seu carro: Carro 1 - EC']],
    ])
  })

  it('leaves out the Fields of people the viewer is not in, and a card left with nothing', () => {
    expect(cards(JACQUE)).toEqual([
      ['Contatos', ['Produção: Bruno Reis · +55 27 99999-0002']],
      ['Check-in · Hotel Taj Mahal', ['Seu quarto: 101']],
      ['Passagem de som', ['Contato: Técnico do teatro']],
    ])
  })

  describe('the item in Highlight (ADR-0021)', () => {
    const saida = {
      ...item(20, 'Saída do hotel', '2026-11-22', '05:30'),
      place: { name: 'Hotel Taj Mahal', timezone: null },
      highlight: true,
    }
    const onlyField = item(21, 'Almoço', '2026-11-22', '12:00', [
      text(30, 'Obs', 'Sem glúten', true),
    ])
    const both: EventItem = {
      ...item(22, 'Show', '2026-11-22', '19:00', [
        {
          id: 31,
          type: 'ADDRESS',
          name: 'Endereço',
          value: 'Largo de São Sebastião',
          highlight: true,
        },
        text(32, 'Figurino', 'azul'),
      ]),
      highlight: true,
    }
    const none = item(23, 'Check-out', '2026-11-22', '11:00', [text(33, 'Obs', 'x')])
    const day: Schedule = {
      marks: [],
      generalInfo: [],
      timeline: [{ date: '2026-11-22', items: [saida, onlyField, both, none] }],
    }
    const shown = summaryCards(day, saidaManaus, LU)

    it('makes a card for an item only in Highlight, with its header and no Fields', () => {
      const card = shown.find((c) => c.line.name === 'Saída do hotel')!

      expect(card.highlights).toEqual([])
      expect(card.date).toBe('2026-11-22')
      expect(card.line.time).toBe('05:30')
      expect(card.line.where.map((w) => w.value)).toEqual(['Hotel Taj Mahal'])
    })

    it('makes a card for an item with only a Field in Highlight, as before', () => {
      expect(shown.find((c) => c.line.name === 'Almoço')?.highlights).toEqual([
        { name: 'Obs', value: 'Sem glúten', was: null },
      ])
    })

    it('shows only the Fields in Highlight when the item is too, an address as text', () => {
      expect(shown.find((c) => c.line.name === 'Show')?.highlights).toEqual([
        { name: 'Endereço', value: 'Largo de São Sebastião', was: null },
      ])
    })

    it('makes no card for an item with neither, in the day order of the production', () => {
      expect(shown.map((c) => c.line.name)).toEqual(['Saída do hotel', 'Almoço', 'Show'])
    })
  })

  it('keeps the day and the local time of each card, none for the General info', () => {
    const [info, room] = summaryCards(schedule, saidaManaus, LU)

    expect([info.date, info.line.time]).toEqual([null, null])
    expect([room.date, room.line.time]).toEqual(['2026-11-20', '14:30'])
  })
})

describe('itemsForYou', () => {
  it('counts the items that reach the person, General info too, leaving out Drafts and Cancelled ones', () => {
    const schedule: Schedule = {
      marks: [],
      generalInfo: [item(1, 'Contatos', null, null)],
      timeline: [
        {
          date: '2026-11-20',
          items: [
            item(2, 'Voo VIX → MAO', '2026-11-20', '08:10'),
            { ...item(3, 'Ensaio no hotel', '2026-11-20', '10:30'), state: 'DRAFT' },
          ],
        },
        {
          date: '2026-11-21',
          items: [
            { ...item(4, 'Rádio', '2026-11-21', '10:00'), state: 'CANCELLED' },
            item(5, 'Show', '2026-11-21', '19:00'),
          ],
        },
      ],
    }

    expect(itemsForYou(schedule, LU)).toBe(3)
  })

  it("counts for an Owner, who gets the whole schedule, only what reaches them: everyone's, chosen for them, or in a Field of people with them", () => {
    const schedule: Schedule = {
      marks: [],
      generalInfo: [],
      timeline: [
        {
          date: '2026-11-22',
          items: [
            item(1, 'Check-out', '2026-11-22', '11:00'),
            {
              ...item(2, 'Rádio', '2026-11-22', '10:00'),
              audience: { kind: 'SELECTED', userIds: [BRUNO] },
            },
            {
              ...item(3, 'Técnica', '2026-11-22', '08:00'),
              audience: { kind: 'SELECTED', userIds: [MATIAS] },
            },
            {
              ...item(4, 'Translado de volta', '2026-11-22', '00:40', [
                people(5, 'Carro 1 - EC', [person(BRUNO, 'Bruno Reis')]),
              ]),
              audience: { kind: 'SELECTED', userIds: [] },
            },
          ],
        },
      ],
    }

    expect(itemsForYou(schedule, BRUNO)).toBe(3)
  })
})

describe('nextItemFor', () => {
  /** Saturday 21 Nov, 15:20 in Manaus. */
  const NOW = new Date('2026-11-21T15:20:00-04:00')
  const schedule = (items: EventItem[]): Schedule => ({
    marks: [],
    generalInfo: [item(1, 'Contato da produção', null, null)],
    timeline: [...new Set(items.map((i) => i.when!.date))].map((date) => ({
      date,
      items: items.filter((i) => i.when!.date === date),
    })),
  })
  const next = (items: EventItem[], viewerId = LU) =>
    nextItemFor(schedule(items), saidaManaus, viewerId, NOW)?.name ?? null

  it('is the first item still ahead today, by its own clock', () => {
    expect(
      next([
        item(2, 'Check-in', '2026-11-21', '14:30'),
        item(4, 'Show', '2026-11-21', '19:00'),
        item(3, 'Passagem de som', '2026-11-21', '16:00'),
      ]),
    ).toBe('Passagem de som')
  })

  it('is the first one of a later day when today has no more', () => {
    expect(
      next([
        item(2, 'Check-in', '2026-11-21', '14:30'),
        item(5, 'Voo de volta', '2026-11-22', '09:00'),
      ]),
    ).toBe('Voo de volta')
  })

  it('reads the time in the zone of the item, not the Event', () => {
    // 15:20 in Manaus is 16:20 in São Paulo: a 16:00 item there is behind.
    const saoPaulo = item(2, 'Ensaio em SP', '2026-11-21', '16:00')
    saoPaulo.when!.timezone = 'America/Sao_Paulo'
    expect(next([saoPaulo, item(3, 'Show', '2026-11-21', '19:00')])).toBe('Show')
  })

  it('skips Drafts, Cancelled items, ones not for the person and ones "a definir"', () => {
    const draft = { ...item(2, 'Rascunho', '2026-11-21', '16:00'), state: 'DRAFT' as const }
    const cancelled = {
      ...item(3, 'Cancelado', '2026-11-21', '17:00'),
      state: 'CANCELLED' as const,
    }
    const others = {
      ...item(4, 'Só Bruno', '2026-11-21', '18:00'),
      audience: { kind: 'SELECTED' as const, userIds: [BRUNO] },
    }
    const untimed = item(5, 'Almoço', '2026-11-21', null)
    expect(next([draft, cancelled, others, untimed, item(6, 'Show', '2026-11-21', '19:00')])).toBe(
      'Show',
    )
  })

  it('is null when nothing is ahead', () => {
    expect(next([item(2, 'Check-in', '2026-11-21', '14:30')])).toBeNull()
  })
})

describe('firstItemFor', () => {
  it("is the person's first timed item of the Event, past or not", () => {
    const schedule: Schedule = {
      marks: [],
      generalInfo: [item(1, 'Contato', null, null)],
      timeline: [
        {
          date: '2026-11-20',
          items: [
            item(2, 'Almoço', '2026-11-20', null),
            {
              ...item(3, 'Só Bruno', '2026-11-20', '06:00'),
              audience: { kind: 'SELECTED', userIds: [BRUNO] },
            },
            item(4, 'Voo', '2026-11-20', '08:10'),
          ],
        },
      ],
    }
    expect(firstItemFor(schedule, saidaManaus, LU)?.name).toBe('Voo')
  })
})

describe('personalItem since the Last seen', () => {
  const named = (userId: number | null, name: string) => ({ userId, name })
  const field = (
    fieldId: number,
    before: MarkedField | null,
    after: MarkedField | null,
  ): ItemMark => ({ attribute: 'field', fieldId, before, after })
  const obsOf = (value: string, name = 'Obs'): MarkedField => ({ kind: 'TEXT', name, value })
  const carOf = (...value: MarkedPerson[]): MarkedField => ({
    kind: 'PEOPLE',
    name: 'Carro 1 - EC',
    value,
  })
  const matias = named(MATIAS, 'Matias Costa')
  const raimundo = named(null, 'Seu Raimundo')
  const lu = named(LU, 'Lu Andrade')
  const swapped = {
    ...translado,
    marks: [
      field(
        3,
        carOf(matias, named(JACQUE, 'Jacque Moreira'), raimundo),
        carOf(matias, lu, raimundo),
      ),
    ],
  }

  it('marks who joined a Field of people and puts who left at its end, struck', () => {
    const [car] = personalItem(swapped, LU).fields
    const shownPeople = car.kind === 'PEOPLE' ? car.people : []

    expect(shownPeople.map((p) => [p.name, p.change])).toEqual([
      ['Matias Costa', null],
      ['Você', 'joined'],
      ['Seu Raimundo', null],
      ['Jacque Moreira', 'left'],
    ])
  })

  it('keeps a Field the viewer left out of theirs, with them struck in it', () => {
    const shown = personalItem(
      {
        fields: [people(3, 'Carro 1 - EC', [person(MATIAS, 'Matias')])],
        marks: [field(3, carOf(lu), carOf(matias))],
      },
      LU,
    )

    expect(shown.fields).toEqual([])
    expect(shown.others[0].people.map((p) => [p.name, p.change])).toEqual([
      ['Matias', 'joined'],
      ['Você', 'left'],
    ])
  })

  it('marks a Field of people created since as new, with nobody joining it', () => {
    const [car] = personalItem({ ...swapped, marks: [field(3, null, carOf(lu))] }, LU).fields

    expect(car).toMatchObject({ added: true, nameWas: null })
    expect(car.kind === 'PEOPLE' && car.people.every((p) => p.change === null)).toBe(true)
  })

  it('gives a text Field changed the value and the name seen, struck; one created is new', () => {
    const shown = personalItem(
      {
        fields: [text(1, 'Obs', 'Despachar no Carro 2'), text(2, 'Local', 'Teatro')],
        marks: [
          field(1, obsOf('Despachar no Carro 1', 'Nota'), obsOf('Despachar no Carro 2')),
          field(2, null, obsOf('Teatro', 'Local')),
        ],
      },
      LU,
    )

    expect(shown.fields).toEqual([
      expect.objectContaining({
        name: 'Obs',
        nameWas: 'Nota',
        was: 'Despachar no Carro 1',
        added: false,
      }),
      expect.objectContaining({ name: 'Local', nameWas: null, was: null, added: true }),
    ])
  })

  it('gives the Fields removed since, the people by name', () => {
    const shown = personalItem(
      {
        fields: [],
        marks: [field(1, obsOf('Levar cabos'), null), field(3, carOf(matias, raimundo), null)],
      },
      LU,
    )

    expect(shown.removed).toEqual([
      { id: 1, name: 'Obs', value: 'Levar cabos' },
      { id: 3, name: 'Carro 1 - EC', value: 'Matias Costa, Seu Raimundo' },
    ])
  })

  it('reads out a Field of people removed with nobody in it, with no "antes"', () => {
    const { removed } = personalItem({ fields: [], marks: [field(3, carOf(), null)] }, LU)

    expect(removed.map(removedFieldSpoken)).toEqual(['Carro 1 - EC apagado'])
  })

  it('marks nothing in an item that is only new (a Draft published)', () => {
    const [car] = personalItem({ ...swapped, isNew: true }, LU).fields
    const shownPeople = car.kind === 'PEOPLE' ? car.people : []

    expect(shownPeople.map((p) => p.change)).toEqual([null, null, null])
  })

  it('strikes the old value of a Field in Highlight on the card of the Summary', () => {
    const show = item(6, 'Show', '2026-11-21', '19:00', [text(1, 'Figurino', 'verde', true)])
    const marks = [field(1, obsOf('azul', 'Figurino'), obsOf('verde', 'Figurino'))]
    const day = { date: '2026-11-21', items: [{ ...show, marks }] }

    const [card] = summaryCards({ marks: [], generalInfo: [], timeline: [day] }, saidaManaus, LU)

    expect(card.highlights).toEqual([{ name: 'Figurino', value: 'verde', was: 'azul' }])
    expect(card.highlights.map(spokenText)).toEqual(['Figurino: antes azul, verde'])
  })
})
