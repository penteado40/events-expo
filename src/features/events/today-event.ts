import { isFinished, todayIn } from '@/shared/domain/local-dates'

import type { Event } from './schemas'

/**
 * The Event "Hoje" opens (PROJ-231): the one happening today in its own timezone, else the next
 * one the person goes to. Only a published, not Cancelled Event counts, and not one they are known
 * not to go to: the API's list does not say (`null`), and the Timeline then reads the Event itself.
 */
export function todayEvent(events: Event[], now: Date): Event | null {
  const going = events
    .filter((e) => e.isParticipant !== false && !e.cancelled && e.state !== 'DRAFT')
    .filter((e) => !isFinished(e.period, now))
    .sort((a, b) => a.period.startDate.localeCompare(b.period.startDate) || a.id - b.id)
  const happening = going.find((e) => e.period.startDate <= todayIn(e.period.timezone, now))
  return happening ?? going[0] ?? null
}
