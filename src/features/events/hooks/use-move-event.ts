import { useMutation, useQueryClient } from '@tanstack/react-query'

import { eventsRepository, type Event } from '../api'
import { eventQueryKey } from './use-event'
import { groupEventsQueryKey } from './use-group-events'

/** A move of the Event's state by its Owner (stories 55 and 56). */
export type EventMove = 'publish' | 'cancel' | 'uncancel'

/**
 * "Publicar", "Cancelar Event" or "Descancelar": the Event shows as the API answered it. Done or
 * refused (someone else moved it first), the Event with all under it (its schedule, its
 * Participants) and the Group's list are read again.
 */
export function useMoveEvent({ id, groupId }: Pick<Event, 'id' | 'groupId'>) {
  const client = useQueryClient()
  return useMutation<Event, unknown, EventMove>({
    mutationFn: (move) => eventsRepository[move](id),
    onSuccess: (event) => {
      client.setQueryData(eventQueryKey(id), event)
    },
    // Not awaited: the answer is already on screen, and the confirmation closes without the reads.
    onSettled: () => {
      void client.invalidateQueries({ queryKey: eventQueryKey(id) })
      void client.invalidateQueries({ queryKey: groupEventsQueryKey(groupId) })
    },
  })
}
