import type { Period } from '@/shared/domain/local-dates'

/** Someone in a Field of people, as the schedule sends them. */
type PersonJson = { userId: number | null; name: string }

/** A Field as the schedule sends it: a value, or people. */
type FieldJson = { id: number; type: string; value?: string; people?: PersonJson[] }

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

/** The marks of an item since the Last seen (shape assumed, PROJ-202, PROJ-207, PROJ-209). */
export type ItemMarks = { isNew?: true; seen?: Record<string, unknown> }

/**
 * The net difference between what a person saw at their Last seen and what reaches them now
 * (events-api glossary, Last seen): per item, the values seen where they differ (a change undone
 * marks nothing); an item that started reaching them, or was a Draft then, only new; one that
 * stopped reaching them, a ghost as they saw it; where and when of the Event as they saw them.
 * What only the production sees (order, Highlight, Audience) is never compared. An item in Draft
 * now is never marked.
 */
export function sinceLastSeen<T extends SeenItem>(
  seen: Snapshot<T>,
  now: Snapshot<T>,
): {
  marks: Map<number, ItemMarks>
  removed: T[]
  eventSeen: { place?: string; period?: Period } | null
} {
  const marks = new Map<number, ItemMarks>()
  const seenById = new Map(seen.items.map((item) => [item.id, item]))
  const nowIds = new Set(now.items.map((item) => item.id))
  for (const item of now.items) {
    if (item.state === 'DRAFT') continue
    const was = seenById.get(item.id)
    if (!was || was.state === 'DRAFT') {
      marks.set(item.id, { isNew: true })
      continue
    }
    const differences = itemDifferences(was, item)
    if (differences) marks.set(item.id, { seen: differences })
  }
  const removed = seen.items.filter((item) => !nowIds.has(item.id) && item.state !== 'DRAFT')
  const eventSeen: { place?: string; period?: Period } = {}
  if (seen.event.place !== now.event.place) eventSeen.place = seen.event.place
  if (JSON.stringify(seen.event.period) !== JSON.stringify(now.event.period)) {
    eventSeen.period = seen.event.period
  }
  return { marks, removed, eventSeen: Object.keys(eventSeen).length ? eventSeen : null }
}

function itemDifferences(was: SeenItem, now: SeenItem): Record<string, unknown> | null {
  const seen: Record<string, unknown> = {}
  if (was.name !== now.name) seen.name = was.name
  if (JSON.stringify(was.when) !== JSON.stringify(now.when)) seen.when = was.when
  const placeWas = was.place?.name ?? null
  if (placeWas !== (now.place?.name ?? null)) seen.place = placeWas
  type FieldSeenJson = { id: number; value?: string | null; people?: PersonJson[] }
  const fields = now.fields.flatMap((field): FieldSeenJson[] => {
    const before = was.fields.find((f) => f.id === field.id)
    if (field.type === 'PEOPLE') {
      const people = (before?.people ?? []).map(({ userId, name }) => ({ userId, name }))
      return before && samePeople(people, field.people ?? []) ? [] : [{ id: field.id, people }]
    }
    if (!before) return [{ id: field.id, value: null }]
    return before.value === field.value ? [] : [{ id: field.id, value: before.value ?? null }]
  })
  if (fields.length) seen.fields = fields
  return Object.keys(seen).length ? seen : null
}

const key = (p: PersonJson) => (p.userId === null ? `name:${p.name}` : `user:${p.userId}`)

/** The same people, the order aside: moving someone up is not a change for the reader. */
function samePeople(a: PersonJson[], b: PersonJson[]): boolean {
  const keys = new Set(b.map(key))
  return a.length === b.length && a.every((p) => keys.has(key(p)))
}
