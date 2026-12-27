import {
  useIsMutating,
  useMutation,
  useMutationState,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import { useCallback, useEffect } from 'react'

import { ApiError, errorMessage } from '@/shared/lib/api-error'

import { itemsRepository } from '../api'
import { onEventWriteRefused } from './use-event'
import { itemOrderMutationKey, scheduleQueryKey, type ItemOrders } from './use-schedule'

/**
 * "Salvar ordem" (PROJ-227): one write per group that changed. The one optimistic write of the app:
 * while it is pending, `useSchedule` draws the new order over the read. It stays pending until the
 * schedule is read again, so a saved order never blinks back; a refused one leaves at once, before
 * that reading. With no connection it fails right away, never waiting to be sent later.
 */
export function useSaveItemOrder(eventId: number) {
  const client = useQueryClient()
  const readAgain = () => client.invalidateQueries({ queryKey: scheduleQueryKey(eventId) })
  return useMutation<void, unknown, ItemOrders>({
    mutationKey: itemOrderMutationKey(eventId),
    networkMode: 'always',
    mutationFn: async (orders) => {
      for (const itemIds of orders) await itemsRepository.orderItems(eventId, itemIds)
    },
    // An older failure must not outlive this save: its "Tentar de novo" would write over this order.
    onMutate: () => forgetFailures(client, eventId),
    onSuccess: readAgain,
    onError: (error) => {
      onEventWriteRefused(client, eventId, error)
      void readAgain()
    },
  })
}

/**
 * Whether an order is still being saved: "Salvar ordem" waits for it, or the older one could land
 * last. Not a mutation `scope`: one waiting in it is paused, and paused ones are kept on the device.
 */
export const useIsSavingItemOrder = (eventId: number) =>
  useIsMutating({ mutationKey: itemOrderMutationKey(eventId) }) > 0

/** The refusals that mean the group is no longer the one that was put in order. */
const CHANGED_MEANWHILE = new Set([
  'EVENT_ITEM_ORDER_INCOMPLETE',
  'EVENT_ITEM_ORDER_MIXED',
  'NOT_FOUND',
])

/**
 * Why the last manual order was not saved, for the Timeline it went back to (W-ErroSalvar);
 * `message` is `null` when it was. `retry` sends the same order again, only where that can work: a
 * refusal would only repeat. It all goes with `dismiss` (a pull to refresh) and when the Timeline
 * closes: what shows then was read after it, and after a timeout the order may have been saved.
 */
export function useItemOrderFailure(eventId: number) {
  const client = useQueryClient()
  const { mutate } = useSaveItemOrder(eventId)
  const dismiss = useCallback(() => forgetFailures(client, eventId), [client, eventId])
  useEffect(() => dismiss, [dismiss])
  const last = useMutationState({
    filters: { mutationKey: itemOrderMutationKey(eventId) },
    select: ({ state }) => ({
      failed: state.status === 'error',
      error: state.error as unknown,
      orders: (state.variables as ItemOrders | undefined) ?? [],
    }),
  }).at(-1)
  if (!last?.failed) return { message: null, dismiss }
  const { error, orders } = last
  return {
    message: failureMessage(error, orders.length),
    dismiss,
    retry: isRefusal(error) ? undefined : () => mutate(orders),
  }
}

function forgetFailures(client: QueryClient, eventId: number) {
  const cache = client.getMutationCache()
  cache
    .findAll({ mutationKey: itemOrderMutationKey(eventId), status: 'error' })
    .forEach((failed) => cache.remove(failed))
}

const isRefusal = (error: unknown) =>
  error instanceof ApiError && error.code !== 'NETWORK' && error.code !== 'INTERNAL_ERROR'

function failureMessage(error: unknown, groups: number): string {
  const reason =
    error instanceof ApiError && CHANGED_MEANWHILE.has(error.code)
      ? 'Alguém mudou estes itens enquanto você ordenava. Confira e ordene de novo.'
      : errorMessage(error)
  // Each group is a write of its own: some may have been saved before the one that failed.
  return `${groups > 1 ? 'Não deu para salvar toda a ordem.' : 'Não deu para salvar a ordem.'} ${reason}`
}
