import { isFinished, todayIn } from '@/shared/domain/local-dates'

import type { Event } from './schemas'

const byStart = (a: Event, b: Event) =>
  a.period.startDate.localeCompare(b.period.startDate) || a.id - b.id

const live = (e: Event, now: Date) =>
  !e.cancelled && e.state !== 'DRAFT' && !isFinished(e.period, now)

/** How many Events of unknown participation are read one by one to find where the person goes. */
const UNKNOWN_LOOKUPS = 5

/**
 * The Event "Hoje" opens (PROJ-231): the one happening today in its own timezone, else the next
 * one the person goes to. Only a published, not Cancelled Event they are a Participant of counts.
 */
export function todayEvent(events: Event[], now: Date): Event | null {
  const going = events.filter((e) => e.isParticipant === true && live(e, now)).sort(byStart)
  const happening = going.find((e) => e.period.startDate <= todayIn(e.period.timezone, now))
  return happening ?? going[0] ?? null
}

/**
 * The Events the Group's list does not say whether the person goes to (`isParticipant: null`) that
 * could be the answer: the first few, soonest first. Each is read on its own (`GET /events/:id`
 * knows) and put back in the list before `todayEvent` chooses.
 */
export function participationToLookUp(events: Event[], now: Date): Event[] {
  return events
    .filter((e) => e.isParticipant === null && live(e, now))
    .sort(byStart)
    .slice(0, UNKNOWN_LOOKUPS)
}
