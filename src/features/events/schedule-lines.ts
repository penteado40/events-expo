import {
  dayHeading,
  isOutsidePeriod,
  type LocalDate,
  type LocalTime,
  type Period,
} from '@/shared/domain/local-dates'
import { timezoneCity } from '@/shared/domain/timezones'

import type { EventItem, Schedule } from './schemas'
import { itemSince, type ItemSince, type MarkedText } from './since-last-seen'

/** One Event item as the Draft Event and the Timeline show it. */
export type ItemLine = {
  id: number
  name: string
  /** Local, as the place's clock shows it; `null` is "a definir" (or an item of the General info). */
  time: LocalTime | null
  /** "horário de São Paulo": only for a time in a zone other than the Event's, by the zone's city. */
  timezoneLabel: string | null
  /** Under the name: the place and the zone's label, each with the old one since the Last seen. */
  where: MarkedText[]
  /** Draft ("RASCUNHO", only Owners see it), published, or Cancelled ("CANCELADO", struck). */
  state: EventItem['state']
  /** Since the person's Last seen: new, changed (what is struck) or removed; `null` unmarked. */
  since: ItemSince | null
  /** The item as the API sent it, for its editor. */
  item: EventItem
}

/** A day of the Timeline: "Sáb 21", and whether it falls outside the Event's period. */
export type DayLines = {
  date: LocalDate
  heading: string
  /** "FORA DO PERÍODO": the eve of the trip, or a day after it. */
  outsidePeriod: boolean
  items: ItemLine[]
}

export type ScheduleLines = {
  generalInfo: ItemLine[]
  days: DayLines[]
  isEmpty: boolean
}

/**
 * The schedule assembly (PRD, pure modules): turns `GET /events/:id/schedule` and the Event's
 * period into the lines of the screen. The General info apart; the days in date order, each item
 * on its own calendar date (the 00:40 transfer after Saturday's show is Sunday's), the untimed
 * first and then by time, ties in the order received (the production's). Every time stays local:
 * the zone only labels it, when it differs from the Event's. Each line marked since the Last seen;
 * `withRemoved`, the items that stopped reaching the person go in too, on their own day (the
 * Timeline): the Summary and the counts leave them out.
 */
export function assembleSchedule(
  schedule: Schedule,
  period: Period,
  { withRemoved = false }: { withRemoved?: boolean } = {},
): ScheduleLines {
  const removed = new Set(withRemoved ? (schedule.removed ?? []) : [])
  const byDate = new Map<LocalDate, EventItem[]>()
  for (const item of [...scheduleItems(schedule), ...removed]) {
    if (!item.when) continue
    byDate.set(item.when.date, [...(byDate.get(item.when.date) ?? []), item])
  }
  const line = (item: EventItem) => lineOf(item, period.timezone, removed.has(item))
  const days = [...byDate.keys()].sort().map((date) => ({
    date,
    heading: dayHeading(date),
    outsidePeriod: isOutsidePeriod(date, period),
    // The sort is stable: ties keep the production's order.
    items: byDate.get(date)!.sort(untimedFirstThenByTime).map(line),
  }))
  const generalInfo = [...schedule.generalInfo, ...[...removed].filter((i) => !i.when)].map(line)
  return { generalInfo, days, isEmpty: generalInfo.length === 0 && days.length === 0 }
}

/**
 * Whether a Participant is told the schedule is not out yet (story 49): nothing in the lines of
 * the Timeline, ghosts included, as one is something to see. A Cancelled Event has its own notice.
 */
export const isNotOutYet = (event: { cancelled: boolean }, timeline: ScheduleLines) =>
  !event.cancelled && timeline.isEmpty

/** Every item of the schedule, the General info's first. */
export function scheduleItems(schedule: Schedule): EventItem[] {
  return [...schedule.generalInfo, ...schedule.timeline.flatMap((day) => day.items)]
}

function untimedFirstThenByTime(a: EventItem, b: EventItem): number {
  const timeA = a.when?.time ?? null
  const timeB = b.when?.time ?? null
  if (timeA === timeB) return 0
  if (timeA === null) return -1
  if (timeB === null) return 1
  return timeA.localeCompare(timeB)
}

function lineOf(item: EventItem, eventTimezone: string, removed: boolean): ItemLine {
  const time = item.when?.time ?? null
  const timezoneLabel =
    item.when && time !== null && item.when.timezone !== eventTimezone
      ? `horário de ${timezoneCity(item.when.timezone)}`
      : null
  const where = item.place?.name ?? null
  const since: ItemSince | null = removed ? { kind: 'removed' } : itemSince(item, eventTimezone)
  const changed = since?.kind === 'changed' ? since : null
  return {
    id: item.id,
    name: item.name,
    time,
    timezoneLabel,
    where: [
      { name: null, value: where, was: changed?.place ?? null },
      { name: null, value: timezoneLabel, was: (time !== null && changed?.zone) || null },
    ].filter(({ value, was }) => value !== null || !!was),
    state: item.state,
    since,
    item,
  }
}
