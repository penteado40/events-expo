import { dayHeading, periodLabel, type Period } from '@/shared/domain/local-dates'
import { timezoneCity } from '@/shared/domain/timezones'

import type { EventItem, ItemMark, MarkedPerson, Schedule } from './schemas'

/**
 * How an item shows since the person's Last seen (stories 32–35, events-api Last seen): new
 * ("NOVO"), changed with what they saw last struck beside what is now (only the net difference),
 * or removed, a ghost of what they saw ("você não está mais neste item"; "item apagado" for the
 * production).
 */
export type ItemSince =
  | { kind: 'new' }
  | { kind: 'removed' }
  | {
      kind: 'changed'
      /** The old time, or day and time when the day changed: "15:00", "Sex 20 · 16:00". */
      time?: string
      name?: string
      /** The old place's name; empty when there was none. */
      place?: string
      /** The label of the old place's zone: "horário de São Paulo". */
      zone?: string
      /** The old state: a Draft published since, a Cancelled item uncancelled. */
      state?: EventItem['state']
    }

/** The mark on one attribute of an item, or none. */
const markOn = <A extends ItemMark['attribute']>(marks: ItemMark[], attribute: A) =>
  marks.find((mark): mark is Extract<ItemMark, { attribute: A }> => mark.attribute === attribute)

/**
 * An item since the Last seen, from the marks the schedule sends (PROJ-202). An item that started
 * reaching the person since (for who goes, a Draft published) is only new: never struck. What the
 * app does not show (the place's address, the order of the people of a Field) marks nothing. A
 * place with no zone of its own is in the Event's (`eventTimezone`);
 * a zone changed marks only an item with a time, whose clock it is.
 */
export function itemSince(
  item: Pick<EventItem, 'marks' | 'isNew' | 'when'>,
  eventTimezone: string,
): ItemSince | null {
  if (item.isNew) return { kind: 'new' }
  const struck: Omit<Extract<ItemSince, { kind: 'changed' }>, 'kind'> = {}

  const name = markOn(item.marks, 'name')
  if (name) struck.name = name.before

  const date = markOn(item.marks, 'date')
  const time = markOn(item.marks, 'time')
  const timeWas = time ? time.before : (item.when?.time ?? null)
  if (date) {
    struck.time = date.before
      ? [dayHeading(date.before), timeWas].filter(Boolean).join(' · ')
      : 'sem data'
  } else if (time) {
    struck.time = timeWas ?? 'a definir'
  }

  const place = markOn(item.marks, 'place')
  if (place) {
    const nameWas = place.before?.name ?? null
    if (nameWas !== (place.after?.name ?? null)) struck.place = nameWas ?? ''
    const zoneWas = place.before?.timezone ?? eventTimezone
    if (item.when?.time && zoneWas !== (place.after?.timezone ?? eventTimezone)) {
      struck.zone = `horário de ${timezoneCity(zoneWas)}`
    }
  }

  const state = markOn(item.marks, 'state')
  if (state) struck.state = state.before

  const fieldsChanged = item.marks.some((mark) => mark.attribute === 'field' && fieldDiffers(mark))
  if (Object.keys(struck).length === 0 && !fieldsChanged) return null
  return { kind: 'changed', ...struck }
}

/** The same person in two lists: by their User, or by the loose name. */
export const personKey = (person: MarkedPerson) =>
  person.userId === null ? `name:${person.name}` : `user:${person.userId}`

/** Whether a mark on a Field shows: created, removed, renamed, its value, or who is in it. */
function fieldDiffers({ before, after }: Extract<ItemMark, { attribute: 'field' }>): boolean {
  if (!before || !after || before.name !== after.name) return true
  if (before.kind !== 'PEOPLE' || after.kind !== 'PEOPLE') return before.value !== after.value
  const now = new Set(after.value.map(personKey))
  return before.value.length !== now.size || before.value.some((p) => !now.has(personKey(p)))
}

/** Whether the Event is still as before a mark on its where and when: an older read of it. */
export const isBehindMarks = (
  event: { place: string; period: Period },
  marks: Schedule['marks'],
): boolean =>
  marks.some((mark) =>
    mark.attribute === 'place'
      ? mark.after !== event.place
      : mark.after.startDate !== event.period.startDate ||
        mark.after.endDate !== event.period.endDate ||
        mark.after.timezone !== event.period.timezone,
  )

/** Where and when of the Event as the person saw them last, where they differ now. */
export type EventSince = {
  place?: string
  /** As it reads: "13 a 15 de nov.". */
  period?: string
  /** The old zone (IANA), for each screen to label as it labels the current one. */
  timezone?: string
}

/**
 * Where and when of the Event at the person's Last seen (story 25), from the marks the schedule
 * sends. The Event is another read: where it is still as they saw it, nothing is struck.
 */
export function eventSince(
  event: { place: string; period: Period },
  schedule: Pick<Schedule, 'marks'> | undefined,
): EventSince {
  const since: EventSince = {}
  for (const mark of schedule?.marks ?? []) {
    if (mark.attribute === 'place') {
      if (mark.before !== event.place) since.place = mark.before
      continue
    }
    const was = periodLabel(mark.before)
    if (was !== periodLabel(event.period)) since.period = was
    if (mark.before.timezone !== event.period.timezone) since.timezone = mark.before.timezone
  }
  return since
}

/**
 * How many changes since the Last seen ("3 mudanças", story 18): each item new, changed or removed,
 * and where and when of the Event, once.
 */
export function changeCount(schedule: Schedule, event: { place: string; period: Period }): number {
  const all = [...schedule.generalInfo, ...schedule.timeline.flatMap((day) => day.items)]
  const items = all.filter((item) => itemSince(item, event.period.timezone) !== null).length
  const moved = Object.keys(eventSince(event, schedule)).length > 0
  return items + (schedule.removed?.length ?? 0) + (moved ? 1 : 0)
}

/**
 * A short text with what the person saw last struck before it: "Figurino: ~~azul~~ verde". No
 * `name` when it says itself ("Seu quarto: 101"); no `value` when there is none any more; `was`
 * empty when it is new where there was none.
 */
export type MarkedText = { name: string | null; value: string | null; was: string | null }

/** A marked text read out, the struck value first: "Figurino: antes azul, verde". */
export const spokenText = ({ name, value, was }: MarkedText) =>
  (name === null ? '' : `${name}: `) + [was && `antes ${was}`, value].filter(Boolean).join(', ')

/** Marked texts read out as `MarkedLine` shows them, on one line. */
export const spokenLine = (parts: MarkedText[]) => parts.map(spokenText).join(' · ')

/** The badge of the changes: "1 MUDANÇA", "3 MUDANÇAS". */
export const changesLabel = (n: number) => `${n} ${n === 1 ? 'MUDANÇA' : 'MUDANÇAS'}`
