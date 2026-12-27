import { useMutationState, useQuery } from '@tanstack/react-query'

import { scheduleRepository } from '../api'
import { withItemOrder } from '../item-order'

export const scheduleQueryKey = (eventId: number) => ['events', eventId, 'schedule'] as const

export const isScheduleKey = (key: readonly unknown[]) =>
  key[0] === 'events' && key[2] === 'schedule' && key.length === 3

/** The saves of the manual order of an Event's items (`useSaveItemOrder`). */
export const itemOrderMutationKey = (eventId: number) => ['events', eventId, 'itemOrder'] as const

/** What a save of the manual order sends: each group that changed, whole, in its new order. */
export type ItemOrders = number[][]

/**
 * The Event's schedule (`GET /events/:id/schedule`): whole for an Owner or the Super admin; for a
 * Viewer, the published and Cancelled items that reach them, none when they are not a Participant.
 * A manual order being saved shows at once, on every screen (PROJ-227), drawn over the read and
 * never put in the cache: a refusal takes it off, and the device never keeps an unsaved order.
 */
export function useSchedule(eventId: number, { enabled = true }: { enabled?: boolean } = {}) {
  const saving = useMutationState({
    filters: { mutationKey: itemOrderMutationKey(eventId), status: 'pending' },
    select: (mutation) => mutation.state.variables as ItemOrders,
  }).flat()
  return useQuery({
    queryKey: scheduleQueryKey(eventId),
    queryFn: () => scheduleRepository.get(eventId),
    enabled,
    select: saving.length > 0 ? (read) => saving.reduce(withItemOrder, read) : undefined,
  })
}
