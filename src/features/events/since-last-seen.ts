import { dayHeading, periodLabel, type Period } from '@/shared/domain/local-dates'

import type { EventItem, FieldSeen, ItemField, PersonSeen, Schedule } from './schemas'

/**
 * How an item shows since the person's Last seen (stories 32–35, events-api Last seen): new
 * ("NOVO"), changed with what they saw last struck beside what is now (only the net difference),
 * or removed, a ghost of what they saw ("você não está mais neste item").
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
    }

/**
 * An item since the Last seen, from what the schedule says the person saw (`seen`) against what
 * it is now: only what really differs is struck, so a change undone marks nothing. An item that
 * started reaching them, or was a Draft when they last saw it, is only new: never struck.
 */
export function itemSince(item: EventItem): ItemSince | null {
  if (item.isNew) return { kind: 'new' }
  const seen = item.seen
  if (!seen) return null
  const struck: { time?: string; name?: string; place?: string } = {}
  if (seen.name !== undefined && seen.name !== item.name) struck.name = seen.name
  if (seen.when !== undefined) {
    const was = seen.when
    const now = item.when
    if (was?.date !== now?.date) {
      struck.time = was ? [dayHeading(was.date), was.time].filter(Boolean).join(' · ') : 'sem data'
    } else if (was?.time !== now?.time) {
      struck.time = was?.time ?? 'a definir'
    }
  }
  if (seen.place !== undefined && seen.place !== (item.place?.name ?? null)) {
    struck.place = seen.place ?? ''
  }
  const fieldsChanged = (seen.fields ?? []).some((was) => fieldDiffers(was, item.fields))
  if (Object.keys(struck).length === 0 && !fieldsChanged) return null
  return { kind: 'changed', ...struck }
}

/** The same person in two lists: by their User, or by the loose name. */
export const personKey = (person: PersonSeen) =>
  person.userId === null ? `name:${person.name}` : `user:${person.userId}`

/**
 * Whether a Field differs from how it was seen: its value, or who is in it (the order aside); one
 * that was not there differs, one removed since does not mark the item.
 */
function fieldDiffers(was: FieldSeen, fields: ItemField[]): boolean {
  const field = fields.find((f) => f.id === was.id)
  if (!field) return false
  if (field.type !== 'PEOPLE')
    return was.value === null || (was.value !== undefined && was.value !== field.value)
  if (!was.people) return false
  const now = new Set(field.people.map(personKey))
  return was.people.length !== now.size || was.people.some((p) => !now.has(personKey(p)))
}

/**
 * Where and when of the Event as the person saw them at their Last seen, where they differ now
 * (story 25): the place, the period as it reads ("13 a 15 de nov.").
 */
export function eventSince(
  event: { place: string; period: Period },
  schedule: Schedule,
): { place?: string; period?: string } {
  const seen = schedule.eventSeen
  const since: { place?: string; period?: string } = {}
  if (seen?.place !== undefined && seen.place !== event.place) since.place = seen.place
  const was = seen?.period && periodLabel(seen.period)
  if (was && was !== periodLabel(event.period)) since.period = was
  return since
}

/**
 * How many changes since the Last seen ("3 mudanças", story 18): each item new, changed or removed,
 * and where and when of the Event, once.
 */
export function changeCount(schedule: Schedule): number {
  const all = [...schedule.generalInfo, ...schedule.timeline.flatMap((day) => day.items)]
  const items = all.filter((item) => itemSince(item) !== null).length
  return items + (schedule.removed?.length ?? 0) + (seenEventDiffers(schedule) ? 1 : 0)
}

function seenEventDiffers(schedule: Schedule): boolean {
  return schedule.eventSeen?.place !== undefined || schedule.eventSeen?.period !== undefined
}

/** The badge of the changes: "1 MUDANÇA", "3 MUDANÇAS". */
export const changesLabel = (n: number) => `${n} ${n === 1 ? 'MUDANÇA' : 'MUDANÇAS'}`
