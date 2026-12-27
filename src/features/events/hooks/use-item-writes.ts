import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'

import { ApiError } from '@/shared/lib/api-error'

import {
  itemsRepository,
  type Event,
  type EventItem,
  type EventItemChanges,
  type EventItemInput,
  type ItemField,
  type LooseNameLink,
} from '../api'
import { fieldKey, FieldWriteError, type FieldWrites } from '../item-draft'
import { onEventWriteRefused } from './use-event'
import { groupEventsQueryKey } from './use-group-events'
import { participantsQueryKey } from './use-participants'
import { scheduleQueryKey } from './use-schedule'

/**
 * What the editor's button does: "Salvar" (or "Criar item") saves the item as it is; "Publicar",
 * on an item in Draft, saves it and then publishes it.
 */
export type SaveAction = 'save' | 'saveAndPublish'

/** A save from the editor: the item's own payload, its Fields' writes, and its action. */
export type ItemSave<Input> = { input: Input; fields: FieldWrites; action: SaveAction }

/** Whether the editor offers Fields of people (PROJ-201). */
export const peopleFieldsAvailable = () => itemsRepository.peopleFieldsAvailable()

/** Whether the editor offers "Quem vê": not over the events-api yet (its schedule omits it). */
export const audienceAvailable = () => itemsRepository.audienceAvailable()

/** Whether the editor offers "no Resumo" (PROJ-200). */
export const highlightAvailable = () => itemsRepository.highlightAvailable()
/** Whether the editor offers "No Resumo" for the item itself (ADR-0021). */
export const itemHighlightAvailable = () => itemsRepository.itemHighlightAvailable()

/** Whether the editor offers Personal notes: not over the events-api yet (PROJ-204, PROJ-205). */
export const personalNotesAvailable = () => itemsRepository.personalNotesAvailable()

/** After a write the schedule is read again (no optimistic update in this slice). */
function useInvalidateSchedule(eventId: number) {
  const client = useQueryClient()
  return () => client.invalidateQueries({ queryKey: scheduleQueryKey(eventId) })
}

/**
 * The Field writes, one route each (PROJ-198): deletes, edits, the new Fields at the end, then the
 * order when it is needed, with the new Fields' ids as they were added. `added` holds the ids of
 * the new Fields a failed save already added (by key): saving again edits them instead. A refused
 * add or edit throws a `FieldWriteError` with the Field's key.
 */
async function writeFields(
  eventId: number,
  itemId: number,
  writes: FieldWrites,
  added = new Map<string, number>(),
) {
  const onField = async (key: string, write: () => Promise<unknown>) => {
    try {
      await write()
    } catch (error) {
      throw new FieldWriteError(key, error)
    }
  }
  for (const fieldId of writes.remove) await itemsRepository.removeField(eventId, itemId, fieldId)
  for (const { id, changes } of writes.update) {
    await onField(fieldKey(id), () => itemsRepository.updateField(eventId, itemId, id, changes))
  }
  for (const { key, input } of writes.add) {
    const { type: _, ...changes } = input
    await onField(key, async () => {
      const id = added.get(key)
      if (id !== undefined) return itemsRepository.updateField(eventId, itemId, id, changes)
      // Added with its Highlight, in one write (PROJ-277).
      added.set(key, (await itemsRepository.addField(eventId, itemId, input)).id)
    })
  }
  if (writes.order) {
    const ids = writes.order.map((ref) => (typeof ref === 'number' ? ref : added.get(ref)!))
    await itemsRepository.orderFields(eventId, itemId, ids)
  }
}

/**
 * "Criar item": born published in a Draft Event and in Draft in a published one, then its Fields,
 * then, from "Publicar", its publishing. When a write fails after the item was created, saving
 * again edits that item and the Fields already added, never creating them twice; the schedule is
 * read again either way.
 */
export function useCreateItem(eventId: number) {
  const client = useQueryClient()
  const invalidateSchedule = useInvalidateSchedule(eventId)
  const created = useRef<{ item: EventItem; added: Map<string, number> } | null>(null)
  return useMutation<EventItem, unknown, ItemSave<EventItemInput>>({
    mutationFn: async ({ input, fields, action }) => {
      const item = created.current
        ? await itemsRepository.update(eventId, created.current.item.id, input)
        : await itemsRepository.create(eventId, input)
      created.current ??= { item, added: new Map() }
      await writeFields(eventId, item.id, fields, created.current.added)
      return action === 'saveAndPublish' ? itemsRepository.publish(eventId, item.id) : item
    },
    onError: (error) => onEventWriteRefused(client, eventId, error, { keepForm: true }),
    onSettled: invalidateSchedule,
  })
}

/**
 * "Salvar" on the item's editor: sends what changed of the item (`null`: nothing), then of its
 * Fields; "Publicar" on an item in Draft publishes it after them.
 */
export function useUpdateItem(eventId: number, itemId: number) {
  const client = useQueryClient()
  const invalidateSchedule = useInvalidateSchedule(eventId)
  return useMutation<void, unknown, ItemSave<EventItemChanges | null>>({
    mutationFn: async ({ input, fields, action }) => {
      if (input) await itemsRepository.update(eventId, itemId, input)
      await writeFields(eventId, itemId, fields)
      if (action === 'saveAndPublish') await itemsRepository.publish(eventId, itemId)
    },
    onError: (error) => onEventWriteRefused(client, eventId, error, { keepForm: true }),
    onSettled: invalidateSchedule,
  })
}

/** "Apagar", after the confirmation. */
export function useDeleteItem(eventId: number) {
  const client = useQueryClient()
  const invalidateSchedule = useInvalidateSchedule(eventId)
  return useMutation<void, unknown, number>({
    mutationFn: (itemId) => itemsRepository.remove(eventId, itemId),
    onError: (error) => onEventWriteRefused(client, eventId, error),
    onSuccess: invalidateSchedule,
  })
}

/** A move of the item's state from its actions (PROJ-194, PROJ-195). */
export type ItemMove = 'publish' | 'cancel' | 'uncancel'

/** "Publicar", "Cancelar item" or "Descancelar", then the schedule read again. */
export function useMoveItem(eventId: number) {
  const client = useQueryClient()
  const invalidateSchedule = useInvalidateSchedule(eventId)
  return useMutation<EventItem, unknown, { itemId: number; move: ItemMove }>({
    mutationFn: ({ itemId, move }) => itemsRepository[move](eventId, itemId),
    onError: (error) => onEventWriteRefused(client, eventId, error),
    onSuccess: invalidateSchedule,
  })
}

/**
 * "Vincular" a loose name to a Participant, in every Field of the Event at once (PROJ-232). Done or
 * not, the schedule (every item) and the Group's list are read again: a timeout may have linked it.
 */
export function useLinkLooseName({ id, groupId }: Pick<Event, 'id' | 'groupId'>) {
  const client = useQueryClient()
  const invalidateSchedule = useInvalidateSchedule(id)
  return useMutation<ItemField[], unknown, LooseNameLink>({
    mutationFn: (link) => itemsRepository.linkLooseName(id, link),
    onError: (error) => {
      onEventWriteRefused(client, id, error, { keepForm: true })
      if (error instanceof ApiError && error.code === 'NOT_A_PARTICIPANT') {
        void client.invalidateQueries({ queryKey: participantsQueryKey(id) })
      }
    },
    // Not waited for: the sheet closes on the answer.
    onSettled: () => {
      void invalidateSchedule()
      void client.invalidateQueries({ queryKey: groupEventsQueryKey(groupId) })
    },
  })
}
