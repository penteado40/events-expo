import type { Period } from '@/shared/domain/local-dates'

/** Someone in a Field of people, as the schedule sends them. */
type PersonJson = { userId: number | null; name: string }

/** A Field as the schedule sends it: a value, or people. */
type FieldJson = {
  id: number
  type: string
  name: string
  value?: string
  people?: PersonJson[]
}

/** An Event item as the schedule sends it, what the net difference compares. */
export type SeenItem = {
  id: number
  name: string
  when: { date: string; time: string | null; timezone: string } | null
  place: { name: string | null; timezone: string | null } | null
  state: string
  fields: FieldJson[]
}

/** What a person had on screen at a read: the items that reached them, and the Event's where and when. */
export type Snapshot<T extends SeenItem = SeenItem> = {
  items: T[]
  event: { place: string; period: Period }
}

/** A mark as the events-api sends it (PROJ-202): the value seen last and the current one. */
type MarkJson = { attribute: string; fieldId?: number; before: unknown; after: unknown }

/** What an item gains in the schedule: its marks and whether it is new to the person (PROJ-207). */
export type ItemMarks = { marks: MarkJson[]; isNew: boolean }

/**
 * The net difference between what a person saw at their Last seen and what reaches them now
 * (events-api glossary, Last seen): per item, a mark for each attribute and Field that differs (a
 * change undone marks nothing); an item that started reaching them, only new; one that stopped
 * reaching them, a ghost as they saw it; and where and when of the Event. The production's reads
 * have the Drafts, so one created since is new to it and one deleted a ghost. What only the
 * production sees (order, Highlight, Audience) is never compared.
 */
export function sinceLastSeen<T extends SeenItem>(
  seen: Snapshot<T>,
  now: Snapshot<T>,
): { items: Map<number, ItemMarks>; removed: T[]; marks: MarkJson[] } {
  const seenById = new Map(seen.items.map((item) => [item.id, item]))
  const nowIds = new Set(now.items.map((item) => item.id))
  const items = new Map(
    now.items.map((item): [number, ItemMarks] => {
      const was = seenById.get(item.id)
      return [item.id, { marks: was ? itemMarks(was, item) : [], isNew: !was }]
    }),
  )
  return {
    items,
    removed: seen.items.filter((item) => !nowIds.has(item.id)),
    marks: [
      ...mark('place', seen.event.place, now.event.place),
      ...mark('period', seen.event.period, now.event.period),
    ],
  }
}

/** The mark on an attribute, or none when both sides are the same. */
function mark(attribute: string, before: unknown, after: unknown): MarkJson[] {
  return same(before, after) ? [] : [{ attribute, before, after }]
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

function itemMarks(was: SeenItem, now: SeenItem): MarkJson[] {
  const fieldIds = new Set([...was.fields, ...now.fields].map((field) => field.id))
  return [
    ...mark('name', was.name, now.name),
    ...mark('date', was.when?.date ?? null, now.when?.date ?? null),
    ...mark('time', was.when?.time ?? null, now.when?.time ?? null),
    ...mark('place', was.place, now.place),
    ...mark('state', was.state, now.state),
    ...[...fieldIds].flatMap((fieldId) =>
      mark('field', markedField(was, fieldId), markedField(now, fieldId)).map((m) => ({
        ...m,
        fieldId,
      })),
    ),
  ]
}

/** A Field of the item as a mark shows it: `kind`, name and value, the people by name. */
function markedField(item: SeenItem, fieldId: number) {
  const field = item.fields.find((f) => f.id === fieldId)
  if (!field) return null
  const { type: kind, name, value, people } = field
  if (kind !== 'PEOPLE') return { kind, name, value }
  return {
    kind,
    name,
    value: (people ?? []).map((person) =>
      person.userId === null ? { name: person.name } : { userId: person.userId, name: person.name },
    ),
  }
}
