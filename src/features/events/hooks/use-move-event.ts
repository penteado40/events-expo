import { useMutation, useQueryClient } from '@tanstack/react-query'

import { ApiError } from '@/shared/lib/api-error'

import { eventsRepository, type Event } from '../api'
import { eventQueryKey } from './use-event'
import { groupEventsQueryKey } from './use-group-events'

/** A move of the Event's state by its Owner (stories 55 and 56). */
export type EventMove = 'publish' | 'cancel' | 'uncancel'

/** Whether the Event is Cancelled, as a refusal tells it; null when it does not say. */
const cancelledPerRefusal = (error: unknown): boolean | null => {
  if (!(error instanceof ApiError)) return null
  if (error.code === 'EVENT_CANCELLED') return true
  return error.code === 'EVENT_NOT_CANCELLED' ? false : null
}

/** The refusal still worth saying: none once the Event left the state it was refused for. */
export const standingRefusal = (error: unknown, { cancelled }: Pick<Event, 'cancelled'>) => {
  const refusedAs = cancelledPerRefusal(error)
  return refusedAs === null || refusedAs === cancelled ? error : null
}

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
    // The refusal tells the Event's state, so the screen catches up without waiting for the read.
    onError: (error) => {
      const cancelled = cancelledPerRefusal(error)
      if (cancelled === null) return
      client.setQueryData<Event>(eventQueryKey(id), (event) => event && { ...event, cancelled })
    },
    // Not awaited: the answer is already on screen, and the confirmation closes without the reads.
    onSettled: () => {
      void client.invalidateQueries({ queryKey: eventQueryKey(id) })
      void client.invalidateQueries({ queryKey: groupEventsQueryKey(groupId) })
    },
  })
}
