import { useQuery, type QueryClient } from '@tanstack/react-query'

import { ApiError } from '@/shared/lib/api-error'

import { eventsRepository } from '../api'

export const eventQueryKey = (eventId: number) => ['events', eventId] as const

/** One Event, where and when (`GET /events/:id`). */
export function useEvent(eventId: number) {
  return useQuery({
    queryKey: eventQueryKey(eventId),
    queryFn: () => eventsRepository.get(eventId),
  })
}

/**
 * After a refused write: `EVENT_CANCELLED` means someone cancelled the Event meanwhile, so it is
 * read again and the screen freezes. From a form (`keepForm`), only on its next opening: freezing
 * now would take away what was typed.
 */
export function onEventWriteRefused(
  client: QueryClient,
  eventId: number,
  error: unknown,
  { keepForm = false }: { keepForm?: boolean } = {},
) {
  if (!(error instanceof ApiError) || error.code !== 'EVENT_CANCELLED') return
  void client.invalidateQueries({
    queryKey: eventQueryKey(eventId),
    refetchType: keepForm ? 'none' : 'active',
  })
}
