import { useMutation, useQueryClient } from '@tanstack/react-query'

import { eventsRepository, type Event, type EventChanges, type EventInput } from '../api'
import { eventQueryKey, onEventWriteRefused } from './use-event'
import { groupEventsQueryKey } from './use-group-events'
import { scheduleQueryKey } from './use-schedule'

/**
 * After a write: the Event as the API answered it, and the Group's list and its schedule read again
 * (the schedule has the marks of where and when, for the Owner's own change too, PROJ-202).
 */
function useOnEventSaved() {
  const client = useQueryClient()
  return (event: Event) => {
    client.setQueryData(eventQueryKey(event.id), event)
    void client.invalidateQueries({ queryKey: scheduleQueryKey(event.id) })
    return client.invalidateQueries({ queryKey: groupEventsQueryKey(event.groupId) })
  }
}

/** "Criar Event": the Owner creates it in the Group, born in Draft. */
export function useCreateEvent(groupId: number) {
  const saved = useOnEventSaved()
  return useMutation<Event, unknown, EventInput>({
    mutationFn: (input) => eventsRepository.create(groupId, input),
    onSuccess: saved,
  })
}

/** "Salvar" on the editing: sends what changed. */
export function useUpdateEvent(eventId: number) {
  const client = useQueryClient()
  const saved = useOnEventSaved()
  return useMutation<Event, unknown, EventChanges>({
    mutationFn: (changes) => eventsRepository.update(eventId, changes),
    onError: (error) => onEventWriteRefused(client, eventId, error, { keepForm: true }),
    onSuccess: saved,
  })
}
