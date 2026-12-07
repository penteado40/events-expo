import { useQueries } from '@tanstack/react-query'

import { scheduleRepository, type Event } from '../api'
import { startingToday } from '../now-view'
import { firstItemFor } from '../personal-schedule'
import type { ItemLine } from '../schedule-lines'
import { scheduleQueryKey } from './use-schedule'

/**
 * The person's first timed item of each Event starting today, by Event id, for `nowView` to know
 * whether it has begun: the schedules are read for those Events only. A schedule that cannot be
 * read (a Viewer's, for now) leaves its Event out, taken as begun. `firstItems` is undefined
 * until every read is in.
 */
export function useFirstItems(
  events: Event[] | undefined,
  viewerId: number | undefined,
  now: Date,
) {
  const today = events ? startingToday(events, now) : []
  const schedules = useQueries({
    queries: today.map((e) => ({
      queryKey: scheduleQueryKey(e.id),
      queryFn: () => scheduleRepository.get(e.id),
    })),
  })
  const reading = !events || schedules.some((schedule) => schedule.isPending)
  const firstItems = new Map<number, ItemLine | null>()
  if (viewerId !== undefined) {
    today.forEach((event, i) => {
      const schedule = schedules[i]?.data
      if (schedule) firstItems.set(event.id, firstItemFor(schedule, event.period, viewerId))
    })
  }
  return {
    firstItems: reading ? undefined : firstItems,
    refetch: () => Promise.all(schedules.map((s) => s.refetch())),
  }
}
