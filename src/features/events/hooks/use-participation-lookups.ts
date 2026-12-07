import { useQueries } from '@tanstack/react-query'

import { eventsRepository, type Event } from '../api'
import { participationToLookUp } from '../now-view'
import { eventQueryKey } from './use-event'

/**
 * The Group's Events with the participation the list leaves open read one by one
 * (`GET /events/:id` knows it), for "Agora" to choose from. `known` is undefined until the list
 * and every lookup are in.
 */
export function useParticipationLookups(events: Event[] | undefined, now: Date) {
  const unknown = events ? participationToLookUp(events, now) : []
  const lookups = useQueries({
    queries: unknown.map((e) => ({
      queryKey: eventQueryKey(e.id),
      queryFn: () => eventsRepository.get(e.id),
    })),
  })
  const looking = lookups.some((lookup) => lookup.isPending)
  const known =
    events && !looking
      ? events.map((e) => lookups.find((l) => l.data?.id === e.id)?.data ?? e)
      : undefined
  return { known, refetch: () => Promise.all(lookups.map((l) => l.refetch())) }
}
