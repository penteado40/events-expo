import { timeIn, todayIn, type LocalDate, type Period } from '@/shared/domain/local-dates'

import { assembleSchedule, scheduleItems, type ItemLine } from './schedule-lines'
import type {
  EventItem,
  FieldPerson,
  ItemField,
  ItemMark,
  MarkedField,
  PeopleField,
  Schedule,
} from './schemas'
import { personKey, type MarkedText } from './since-last-seen'

/** One person of a Field of people as the viewer sees them. */
export type ShownPerson = {
  userId: number | null
  /** "Você" for the viewer. */
  name: string
  /** Their own name, the viewer's too: the avatar shows its initials ("LA", never "VO"). */
  avatarName: string
  isYou: boolean
  /** A loose name: someone with no login ("SEM LOGIN"), with no phone to call. */
  loose: boolean
  /** A User who no longer goes ("fora do Event"). */
  outOfEvent: boolean
  /** Their Personal note, where the viewer may see it. */
  note: string | null
  /** Over the viewer's own note: who else sees it. */
  noteLabel: string | null
  /** Since the Last seen: "ENTROU", or "saiu", struck at the Field's end. */
  change: 'joined' | 'left' | null
}

export type ShownPeopleField = {
  kind: 'PEOPLE'
  id: number
  name: string
  /** Its old name, struck; `null` when it is the same. */
  nameWas: string | null
  /** Created since the Last seen: "NOVO", with nobody marked as joining it. */
  added: boolean
  /** Whether the viewer is in it. */
  isYours: boolean
  people: ShownPerson[]
}

export type ShownTextField = {
  kind: 'TEXT' | 'ADDRESS'
  id: number
  name: string
  /** Its old name, struck; `null` when it is the same. */
  nameWas: string | null
  value: string
  /** The value seen at the Last seen, struck beside the new one; `null` unchanged or new. */
  was: string | null
  /** Not there at the Last seen: "NOVO". */
  added: boolean
}

export type ShownField = ShownTextField | ShownPeopleField

/** A Field removed since the Last seen, all struck: its value, or the people it had by name (if any). */
export type RemovedField = { id: number; name: string; value: string }

/** A removed Field read out: "Obs apagado, antes Levar cabos". */
export const removedFieldSpoken = ({ name, value }: RemovedField) =>
  `${name} apagado${value && `, antes ${value}`}`

/** An Event item as a person sees it (stories 27, 38–40, 43). */
export type PersonalItem = {
  /** Every Field in the production's order; of the Fields of people, only those with the viewer. */
  fields: ShownField[]
  /** The Fields of people without the viewer, behind "Ver todos" (the other cars). */
  others: ShownPeopleField[]
  /** The viewer's own Fields of people, named: "Seu quarto: 101". */
  yours: string[]
  /** The Fields removed since the Last seen, struck after the others. */
  removed: RemovedField[]
}

/**
 * An item for the person who sees it (PRD, schedule assembly): the Fields of people filtered to
 * the viewer's own, the rest kept for "Ver todos"; each Personal note shown where it may be, the
 * viewer's own always (the API already leaves out the ones they may not see) and the others' only
 * where the Field shows them to everyone in the item. Since the Last seen, from the item's marks: a
 * Field's old name and value, a new Field, one removed, who joined a Field of people and who left
 * it (at its end, struck); nothing in an item that is only new (a Draft published), as `itemSince`.
 */
export function personalItem(
  item: Pick<EventItem, 'fields' | 'marks' | 'isNew'>,
  viewerId: number,
): PersonalItem {
  const fields: ShownField[] = []
  const others: ShownPeopleField[] = []
  const yours: string[] = []
  for (const field of item.fields) {
    const mark = fieldMark(item, field.id)
    if (field.type !== 'PEOPLE') {
      fields.push({
        kind: field.type,
        id: field.id,
        name: field.name,
        nameWas: nameWas(field, mark),
        value: field.value,
        was: valueWas(field, mark),
        added: mark?.before === null,
      })
      continue
    }
    const shown = shownPeopleField(field, viewerId, mark)
    if (shown.isYours) {
      fields.push(shown)
      yours.push(yourFieldLabel(field.name))
    } else {
      others.push(shown)
    }
  }
  return { fields, others, yours, removed: removedFields(item) }
}

type FieldMark = Extract<ItemMark, { attribute: 'field' }>

const fieldMarks = (item: Pick<EventItem, 'marks' | 'isNew'>): FieldMark[] =>
  item.isNew ? [] : item.marks.filter((mark) => mark.attribute === 'field')

/** What changed in one Field of the item since the Last seen, if anything. */
const fieldMark = (item: Pick<EventItem, 'marks' | 'isNew'>, fieldId: number) =>
  fieldMarks(item).find((mark) => mark.fieldId === fieldId)

/** The old name of a Field renamed since. */
const nameWas = (field: ItemField, mark: FieldMark | undefined) =>
  mark?.before && mark.before.name !== field.name ? mark.before.name : null

/** The old value of a text or address Field, where it differs from the one shown. */
const valueWas = (field: Exclude<ItemField, PeopleField>, mark: FieldMark | undefined) =>
  mark?.before && mark.before.kind !== 'PEOPLE' && mark.before.value !== field.value
    ? mark.before.value
    : null

const markedValue = (field: MarkedField) =>
  field.kind === 'PEOPLE' ? field.value.map((person) => person.name).join(', ') : field.value

const removedFields = (item: Pick<EventItem, 'marks' | 'isNew'>): RemovedField[] =>
  fieldMarks(item).flatMap(({ fieldId, before, after }) =>
    before && !after ? [{ id: fieldId, name: before.name, value: markedValue(before) }] : [],
  )

function shownPeopleField(
  field: PeopleField,
  viewerId: number,
  mark: FieldMark | undefined,
): ShownPeopleField {
  const forAll = field.personalNotesVisibility === 'ALL'
  const seen = mark?.before?.kind === 'PEOPLE' ? mark.before.value : null
  const before = seen && new Set(seen.map(personKey))
  const now = new Set(field.people.map(personKey))
  const people = field.people.map((person: FieldPerson): ShownPerson => {
    const isYou = person.userId === viewerId
    return {
      userId: person.userId,
      name: isYou ? 'Você' : person.name,
      avatarName: person.name,
      isYou,
      loose: person.userId === null,
      outOfEvent: person.outOfEvent,
      note: isYou || forAll ? person.personalNote : null,
      noteLabel:
        isYou && person.personalNote
          ? forAll
            ? 'Sua nota · todos no item veem'
            : 'Sua nota · só você e a produção'
          : null,
      change: before && !before.has(personKey(person)) ? 'joined' : null,
    }
  })
  const left = (seen ?? [])
    .filter((person) => !now.has(personKey(person)))
    .map((person): ShownPerson => {
      const isYou = person.userId === viewerId
      return {
        userId: person.userId,
        name: isYou ? 'Você' : person.name,
        avatarName: person.name,
        isYou,
        loose: person.userId === null,
        outOfEvent: false,
        note: null,
        noteLabel: null,
        change: 'left',
      }
    })
  return {
    kind: 'PEOPLE',
    id: field.id,
    name: field.name,
    nameWas: nameWas(field, mark),
    added: mark?.before === null,
    isYours: people.some((p) => p.isYou),
    people: [...people, ...left],
  }
}

/**
 * The viewer's Field of people named after its kind, the first word of its name: "Carro 1 - EC" is
 * "Seu carro: Carro 1 - EC"; a kind and a bare number, "Quarto 101", only "Seu quarto: 101". A
 * name of one word has no kind: "Você está em Motoristas".
 */
export function yourFieldLabel(name: string): string {
  const [kind, ...rest] = name.trim().split(/\s+/)
  if (rest.length === 0) return `Você está em ${name.trim()}`
  const remainder = rest.join(' ')
  return `Seu ${kind.toLowerCase()}: ${/^\d+$/.test(remainder) ? remainder : name.trim()}`
}

/**
 * A card of the Summary: the item (its header is always shown: name, day, time and place), its day
 * (none in the General info) and its Highlights, none for an item only in Highlight itself.
 */
export type SummaryCard = {
  line: ItemLine
  date: LocalDate | null
  /** The Fields in Highlight in short: "Contato: Técnico do teatro", "Seu quarto: 101". */
  highlights: MarkedText[]
}

/** The text and address Fields of an item in Highlight, in its order, with their struck values. */
export const textHighlights = (item: EventItem): MarkedText[] =>
  item.fields.flatMap((field) => textHighlight(item, field))

function textHighlight(item: EventItem, field: ItemField): MarkedText[] {
  if (!field.highlight || field.type === 'PEOPLE') return []
  const was = valueWas(field, fieldMark(item, field.id))
  return [{ name: field.name, value: field.value, was }]
}

/**
 * The Summary for a person (story 26, events-api Summary): the General info first, then the
 * Timeline in its order, one card per item in Highlight or with a Field in Highlight (ADR-0021),
 * always with the item's header and only the Fields in Highlight: a text or address Field as
 * "Name: value", a Field of people only the viewer's own ("Seu carro: Carro 1 - EC"). An item in
 * Highlight with no Field in Highlight (or none of them the viewer's) shows only its header; an
 * item left with nothing to show makes no card.
 */
export function summaryCards(schedule: Schedule, period: Period, viewerId: number): SummaryCard[] {
  const lines = assembleSchedule(schedule, period)
  const dated = [
    ...lines.generalInfo.map((line) => ({ line, date: null })),
    ...lines.days.flatMap((day) => day.items.map((line) => ({ line, date: day.date }))),
  ]
  return dated.flatMap(({ line, date }) => {
    const highlights = line.item.fields.flatMap((field) => {
      if (field.type !== 'PEOPLE') return textHighlight(line.item, field)
      const isYours = field.highlight && field.people.some((p) => p.userId === viewerId)
      return isYours ? [{ name: null, value: yourFieldLabel(field.name), was: null }] : []
    })
    return line.item.highlight || highlights.length > 0 ? [{ line, date, highlights }] : []
  })
}

/**
 * How many items reach the person in their schedule (story 18, "9 itens para você"): published
 * ones (a Draft is the production's, a Cancelled one is gone) whose Audience takes them in (everyone
 * who goes, or chosen by name) or that have them in a Field of people. A Viewer's schedule comes
 * already cut to theirs, with no Audience told; an Owner's is whole, so the rule is applied here too.
 */
export function itemsForYou(schedule: Schedule, viewerId: number): number {
  return scheduleItems(schedule).filter((item) => reachesYou(item, viewerId)).length
}

function reachesYou(item: EventItem, viewerId: number): boolean {
  return (
    item.state === 'PUBLISHED' &&
    (!item.audience ||
      item.audience.kind === 'ALL' ||
      item.audience.userIds.includes(viewerId) ||
      item.fields.some((f) => f.type === 'PEOPLE' && f.people.some((p) => p.userId === viewerId)))
  )
}

/**
 * Whether a timed item is still ahead: on a later day, or later today, each read by the clock of
 * its own zone. An item "a definir" never is.
 */
export function isAhead(line: ItemLine, now: Date): boolean {
  const when = line.item.when
  if (!when || line.time === null) return false
  const today = todayIn(when.timezone, now)
  return when.date > today || (when.date === today && line.time > timeIn(when.timezone, now))
}

/**
 * The person's first timed item of the Event, past or not: when the Event begins for them. An
 * Event starting today has begun once it is behind (`nowView`).
 */
export function firstItemFor(
  schedule: Schedule,
  period: Period,
  viewerId: number,
): ItemLine | null {
  return (
    assembleSchedule(schedule, period)
      .days.flatMap((day) => day.items)
      .find((line) => line.time !== null && reachesYou(line.item, viewerId)) ?? null
  )
}

/**
 * The next item for the person in an Event happening now ("Próximo: Passagem de som · 16:00"): the
 * first timed one that reaches them still ahead today, each read by the clock of its own zone, or
 * else the first of a later day. `null` when nothing is ahead.
 */
export function nextItemFor(
  schedule: Schedule,
  period: Period,
  viewerId: number,
  now: Date,
): ItemLine | null {
  for (const day of assembleSchedule(schedule, period).days) {
    const found = day.items.find((line) => reachesYou(line.item, viewerId) && isAhead(line, now))
    if (found) return found
  }
  return null
}
