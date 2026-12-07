import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { scheduleRepository } from '../api'
import { scheduleQueryKey, useSchedule } from './use-schedule'

/** The Event's screens open now, and whether this visit marked its Last seen, per cache. */
type Visit = { screens: number; marked: boolean }
const visitsByClient = new WeakMap<QueryClient, Map<number, Visit>>()

function visitsOf(client: QueryClient): Map<number, Visit> {
  let visits = visitsByClient.get(client)
  if (!visits) {
    visits = new Map()
    visitsByClient.set(client, visits)
  }
  return visits
}

/**
 * Opening the Event marks the Last seen (story 36, PROJ-202): once per visit, with the `seenUpTo`
 * of the schedule read on screen, so its marks show in this visit and go in the next. A visit
 * lasts while any of the Event's screens that mark is open (the Summary, the Timeline); through it
 * the marked read is held, never read again on its own (a remount, the app's return), only by
 * pulling to refresh, and the item opened from it shows the same read. Leaving the last screen
 * lets the next opening read and mark again. Nothing when the schedule may not be read, or the API
 * sends no `seenUpTo` (the events-api has no Last seen yet); a failure is left alone, the next
 * opening marks it.
 */
export function useMarkSeen(eventId: number, { enabled = true }: { enabled?: boolean } = {}) {
  const client = useQueryClient()
  const schedule = useSchedule(eventId, { enabled })
  const { mutate } = useMutation({
    mutationFn: (seenUpTo: string) => scheduleRepository.markSeen(eventId, seenUpTo),
  })
  // Only a read that is current: one left from an earlier visit is read again first.
  const current = !schedule.isFetching && (schedule.isFetchedAfterMount || !schedule.isStale)
  const seenUpTo = current ? schedule.data?.seenUpTo : undefined

  useEffect(() => {
    if (!enabled) return
    const visits = visitsOf(client)
    const visit = visits.get(eventId) ?? { screens: 0, marked: false }
    visit.screens += 1
    visits.set(eventId, visit)
    return () => {
      visit.screens -= 1
      if (visit.screens > 0) return
      visits.delete(eventId)
      if (!visit.marked) return
      const key = scheduleQueryKey(eventId)
      client.setQueryDefaults(key, {})
      void client.invalidateQueries({ queryKey: key, exact: true, refetchType: 'none' })
    }
  }, [client, eventId, enabled])

  useEffect(() => {
    const visit = visitsOf(client).get(eventId)
    if (!enabled || !seenUpTo || !visit || visit.marked) return
    visit.marked = true
    client.setQueryDefaults(scheduleQueryKey(eventId), { staleTime: Infinity })
    mutate(seenUpTo)
  }, [client, eventId, enabled, seenUpTo, mutate])
}
