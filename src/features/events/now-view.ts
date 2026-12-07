import {
  daysBetween,
  isFinished,
  periodDays,
  todayIn,
  type LocalTime,
} from '@/shared/domain/local-dates'

import { isAhead } from './personal-schedule'
import type { ItemLine } from './schedule-lines'
import type { Event } from './schemas'

const byStart = (a: Event, b: Event) =>
  a.period.startDate.localeCompare(b.period.startDate) || a.id - b.id

const live = (e: Event, now: Date) =>
  !e.cancelled && e.state !== 'DRAFT' && !isFinished(e.period, now)

/** How many Events of unknown participation are read one by one to find where the person goes. */
const UNKNOWN_LOOKUPS = 5

/**
 * What the "Agora" tab shows (PROJ-231): the Events happening today in their own timezone, by
 * start date (one opens its Timeline, more are cards); else the next one the person goes to, with
 * its start time when that is today; else nothing. Only a published, not Cancelled Event they are a
 * Participant of counts.
 */
export type NowView =
  | { kind: 'happening'; events: Event[] }
  | { kind: 'next'; event: Event; startsAt: LocalTime | null }
  | { kind: 'none' }

/**
 * Chooses the scene of "Agora" from the Group's Events, as `NowView` describes. An Event whose
 * first day is today is happening only once the person's first item of it has come (`firstItems`,
 * by Event id, from `firstItemFor`); before that it is the next one, "Começa hoje às 19:00".
 */
export function nowView(
  events: Event[],
  now: Date,
  firstItems: ReadonlyMap<number, ItemLine | null> = new Map(),
): NowView {
  const going = events.filter((e) => e.isParticipant === true && live(e, now)).sort(byStart)
  const startsLater = (e: Event) => {
    const first = firstItems.get(e.id)
    return e.period.startDate === todayIn(e.period.timezone, now) && !!first && isAhead(first, now)
  }
  const happening = going.filter(
    (e) => e.period.startDate <= todayIn(e.period.timezone, now) && !startsLater(e),
  )
  if (happening.length > 0) return { kind: 'happening', events: happening }
  const next = going[0]
  if (!next) return { kind: 'none' }
  return {
    kind: 'next',
    event: next,
    startsAt: startsLater(next) ? firstItems.get(next.id)!.time : null,
  }
}

/**
 * The Events the person goes to whose first day is today in their timezone: each one's schedule
 * is read to know whether it has begun (`nowView`).
 */
export function startingToday(events: Event[], now: Date): Event[] {
  return events.filter(
    (e) =>
      e.isParticipant === true &&
      live(e, now) &&
      e.period.startDate === todayIn(e.period.timezone, now),
  )
}

/**
 * The Events the Group's list does not say whether the person goes to (`isParticipant: null`) that
 * could be the answer: the first few, soonest first. Each is read on its own (`GET /events/:id`
 * knows) and put back in the list before `nowView` chooses.
 */
export function participationToLookUp(events: Event[], now: Date): Event[] {
  return events
    .filter((e) => e.isParticipant === null && live(e, now))
    .sort(byStart)
    .slice(0, UNKNOWN_LOOKUPS)
}

/**
 * When the next Event starts, counted in its own timezone: "Começa hoje às 19:00" (the time of the
 * person's first item), "Começa amanhã", "Começa em 3 dias".
 */
export function startsIn(event: Event, now: Date, startsAt: LocalTime | null = null): string {
  const days = daysBetween(todayIn(event.period.timezone, now), event.period.startDate)
  if (days <= 0) return startsAt ? `Começa hoje às ${startsAt}` : 'Começa hoje'
  return days === 1 ? 'Começa amanhã' : `Começa em ${days} dias`
}

/** Which day of the Event today is, in its timezone: "dia 2 de 3". */
export function eventDay(event: Event, now: Date): { day: number; days: number } {
  const { period } = event
  return {
    day: daysBetween(period.startDate, todayIn(period.timezone, now)) + 1,
    days: periodDays(period),
  }
}
