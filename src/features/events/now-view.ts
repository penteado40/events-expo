import { daysBetween, isFinished, periodDays, todayIn } from '@/shared/domain/local-dates'

import type { Event } from './schemas'

const byStart = (a: Event, b: Event) =>
  a.period.startDate.localeCompare(b.period.startDate) || a.id - b.id

const live = (e: Event, now: Date) =>
  !e.cancelled && e.state !== 'DRAFT' && !isFinished(e.period, now)

/** How many Events of unknown participation are read one by one to find where the person goes. */
const UNKNOWN_LOOKUPS = 5

/**
 * What the "Agora" tab shows (PROJ-231): the Events happening today in their own timezone, by
 * start date (one opens its Timeline, more are cards); else the next one the person goes to; else
 * nothing. Only a published, not Cancelled Event they are a Participant of counts.
 */
export type NowView =
  { kind: 'happening'; events: Event[] } | { kind: 'next'; event: Event } | { kind: 'none' }

/** Chooses the scene of "Agora" from the Group's Events, as `NowView` describes. */
export function nowView(events: Event[], now: Date): NowView {
  const going = events.filter((e) => e.isParticipant === true && live(e, now)).sort(byStart)
  const happening = going.filter((e) => e.period.startDate <= todayIn(e.period.timezone, now))
  if (happening.length > 0) return { kind: 'happening', events: happening }
  return going[0] ? { kind: 'next', event: going[0] } : { kind: 'none' }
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

/** When the next Event starts, counted in its own timezone: "Começa amanhã", "Começa em 3 dias". */
export function startsIn(event: Event, now: Date): string {
  const days = daysBetween(todayIn(event.period.timezone, now), event.period.startDate)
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
