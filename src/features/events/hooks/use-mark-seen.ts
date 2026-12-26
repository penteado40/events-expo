import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { scheduleRepository } from '../api'
import { isBehindMarks } from '../since-last-seen'
import { eventQueryKey, useEvent } from './use-event'
import { scheduleQueryKey, useSchedule } from './use-schedule'

/**
 * The Event's screens open now, whether this visit marked its Last seen, and how many reads of the
 * schedule had come before it, per cache.
 */
type Visit = { screens: number; marked: boolean; readsBefore: number }
const visitsByClient = new WeakMap<QueryClient, Map<number, Visit>>()

function visitsOf(client: QueryClient): Map<number, Visit> {
  let visits = visitsByClient.get(client)
  if (!visits) {
    visits = new Map()
    visitsByClient.set(client, visits)
  }
  return visits
}

/** How many reads of the schedule have come so far: one restored from the device is none of them. */
const readsSoFar = (client: QueryClient, eventId: number) =>
  client.getQueryState(scheduleQueryKey(eventId))?.dataUpdateCount ?? 0

/**
 * Opening the Event marks the Last seen (story 36, PROJ-202), for everyone who opens it: Owners
 * and who does not go too. Once per visit, with the `seenUpTo` of a schedule read in it, so its
 * marks show in this visit and go in the next. Opening always reads again, and a read from before
 * (the Início's, or the one saved on the device) is never sent: it waits for one that comes, and
 * for the Event itself when the one on screen is from before the marks of its where and when. A
 * visit lasts while any of the Event's screens is open (its first one, in every form, and the Timeline);
 * through it the marked read is held, never read again on its own (a remount, the app's return),
 * only after a write of theirs or by pulling to refresh, and the item opened from it shows the same
 * read. Leaving the last screen lets the next opening read and mark again. A failure is left alone,
 * the next opening marks it.
 */
export function useMarkSeen(eventId: number, { enabled = true }: { enabled?: boolean } = {}) {
  const client = useQueryClient()
  const { data, dataUpdatedAt, isFetching } = useSchedule(eventId, { enabled })
  const { data: event, dataUpdatedAt: eventReadAt } = useEvent(eventId)
  const seenUpTo = data?.seenUpTo
  // Its header would not show what the marks say changed: that would be seen without being shown.
  const eventBehind =
    !!data && !!event && eventReadAt < dataUpdatedAt && isBehindMarks(event, data.marks)
  const { mutate } = useMutation({
    mutationFn: (upTo: string) => scheduleRepository.markSeen(eventId, upTo),
  })

  useEffect(() => {
    if (!enabled) return
    const key = scheduleQueryKey(eventId)
    const visits = visitsOf(client)
    let visit = visits.get(eventId)
    if (!visit) {
      visit = { screens: 0, marked: false, readsBefore: readsSoFar(client, eventId) }
      visits.set(eventId, visit)
      // However fresh what is there; one already on its way is the read of this visit.
      void client.refetchQueries({ queryKey: key, exact: true }, { cancelRefetch: false })
    }
    const opened = visit
    opened.screens += 1
    return () => {
      opened.screens -= 1
      // The Event's bar swaps the Summary for the Timeline: the one leaves just before the other
      // comes, and the visit goes on. It ends once no screen came in its place.
      setTimeout(() => {
        if (opened.screens > 0 || visits.get(eventId) !== opened) return
        visits.delete(eventId)
        if (!opened.marked) return
        client.setQueryDefaults(key, {})
        void client.invalidateQueries({ queryKey: key, exact: true, refetchType: 'none' })
      }, 0)
    }
  }, [client, eventId, enabled])

  useEffect(() => {
    if (!enabled || !eventBehind) return
    void client.invalidateQueries({ queryKey: eventQueryKey(eventId), exact: true })
  }, [client, eventId, enabled, eventBehind])

  useEffect(() => {
    const visit = visitsOf(client).get(eventId)
    if (!enabled || isFetching || eventBehind || !seenUpTo || !visit || visit.marked) return
    if (readsSoFar(client, eventId) <= visit.readsBefore) return
    visit.marked = true
    client.setQueryDefaults(scheduleQueryKey(eventId), { staleTime: Infinity })
    mutate(seenUpTo)
    // `dataUpdatedAt`: a new read may bring the same `seenUpTo` as the one before the visit.
  }, [client, eventId, enabled, isFetching, eventBehind, seenUpTo, dataUpdatedAt, mutate])
}
