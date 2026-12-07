import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

import { scheduleRepository } from '../api'
import { useSchedule } from './use-schedule'

/**
 * Opening the Event marks the Last seen (story 36, PROJ-202): once per opening, with the
 * `seenUpTo` of the schedule read on screen, so its marks show in this visit and go in the next.
 * The read is not done again: what changed stays marked while the person is here. Nothing when
 * the schedule may not be read, or the API sends no `seenUpTo` (the events-api has no Last seen
 * yet); a failure is left alone, the next opening marks it.
 */
export function useMarkSeen(eventId: number, { enabled = true }: { enabled?: boolean } = {}) {
  const schedule = useSchedule(eventId, { enabled })
  const marked = useRef(false)
  const { mutate } = useMutation({
    mutationFn: (seenUpTo: string) => scheduleRepository.markSeen(eventId, seenUpTo),
  })
  const seenUpTo = schedule.data?.seenUpTo

  useEffect(() => {
    if (!enabled || !seenUpTo || marked.current) return
    marked.current = true
    mutate(seenUpTo)
  }, [enabled, seenUpTo, mutate])
}
