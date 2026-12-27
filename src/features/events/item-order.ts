import { dayHeading, type LocalTime } from '@/shared/domain/local-dates'

import type { EventItem, Schedule } from './schemas'

/**
 * Items whose order the time does not decide (events-api, `PUT …/items/order`): those of the General
 * info, those of one day with no time, or those of one day at the same local time. Only inside one
 * of these do items trade places.
 */
export type OrderGroup = {
  key: string
  /** As the row says it: "19:00", "a definir", or nothing in the General info. */
  time: LocalTime | 'a definir' | null
  items: EventItem[]
}

/** A block of the "Ordem" screen: the General info, or a day, with its groups. */
export type OrderBlock = { key: string; heading: string; groups: OrderGroup[] }

const groupKey = ({ when }: EventItem) => (when ? `${when.date} ${when.time ?? ''}` : 'general')

/** What the Owner can put in order: only groups of two items or more, as the Timeline has them. */
export function orderBlocks(schedule: Schedule): OrderBlock[] {
  const blocks = [
    { key: 'general', heading: 'Informações gerais', items: schedule.generalInfo },
    ...schedule.timeline.map(({ date, items }) => ({
      key: date,
      heading: `${dayHeading(date)} · sem hora e empates`,
      items,
    })),
  ]
  return blocks
    .map(({ items, ...block }) => ({ ...block, groups: groupsOf(items) }))
    .filter(({ groups }) => groups.length > 0)
}

function groupsOf(items: EventItem[]): OrderGroup[] {
  const groups = new Map<string, OrderGroup>()
  for (const item of items) {
    const key = groupKey(item)
    const time = item.when && (item.when.time ?? 'a definir')
    const group = groups.get(key) ?? { key, time, items: [] }
    group.items.push(item)
    groups.set(key, group)
  }
  return [...groups.values()].filter((group) => group.items.length > 1)
}

/** The ids with the one at `from` moved to `to`, the others keeping their order. */
export function moveId(ids: readonly number[], from: number, to: number): number[] {
  const moved = ids.filter((_, index) => index !== from)
  moved.splice(to, 0, ids[from])
  return moved
}

/**
 * The schedule with one group in a new order, every other item where it was. Orders that no longer
 * name the whole group (an item came, left or changed its time meanwhile) change nothing.
 */
export function withItemOrder(schedule: Schedule, itemIds: readonly number[]): Schedule {
  return {
    ...schedule,
    generalInfo: inOrder(schedule.generalInfo, itemIds),
    timeline: schedule.timeline.map((day) => ({ ...day, items: inOrder(day.items, itemIds) })),
  }
}

function inOrder(items: EventItem[], itemIds: readonly number[]): EventItem[] {
  const first = items.find((item) => item.id === itemIds[0])
  if (!first) return items
  const group = new Map(
    items.filter((item) => groupKey(item) === groupKey(first)).map((item) => [item.id, item]),
  )
  if (group.size !== itemIds.length || !itemIds.every((id) => group.has(id))) return items
  const next = itemIds.map((id) => group.get(id)!)
  return items.map((item) => (group.has(item.id) ? next.shift()! : item))
}

/** The orders to save: the groups whose items are not in the order they were read in. */
export function changedOrders(read: Schedule, ordered: Schedule): number[][] {
  const orders = (schedule: Schedule) =>
    orderBlocks(schedule).flatMap(({ groups }) => groups.map(({ items }) => items.map((i) => i.id)))
  const before = new Set(orders(read).map(String))
  return orders(ordered).filter((ids) => !before.has(String(ids)))
}

/**
 * Where a row dragged by `dy` stands among its group's rows (their heights, in the order drawn):
 * it takes a neighbor's place once past half of it, and never leaves the group.
 */
export function dropIndex(heights: readonly number[], gap: number, from: number, dy: number) {
  const step = dy < 0 ? -1 : 1
  let index = from
  let left = Math.abs(dy)
  while (index + step >= 0 && index + step < heights.length) {
    const next = heights[index + step] + gap
    if (left <= next / 2) break
    left -= next
    index += step
  }
  return index
}
