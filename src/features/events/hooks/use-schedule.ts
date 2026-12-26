import { useQuery } from '@tanstack/react-query'

import { scheduleRepository } from '../api'

export const scheduleQueryKey = (eventId: number) => ['events', eventId, 'schedule'] as const

export const isScheduleKey = (key: readonly unknown[]) =>
  key[0] === 'events' && key[2] === 'schedule' && key.length === 3

/**
 * The Event's schedule (`GET /events/:id/schedule`): whole for an Owner or the Super admin; for a
 * Viewer, the published and Cancelled items that reach them, none when they are not a Participant.
 */
export function useSchedule(eventId: number, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: scheduleQueryKey(eventId),
    queryFn: () => scheduleRepository.get(eventId),
    enabled,
  })
}
