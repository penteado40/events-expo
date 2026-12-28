import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'

import { ApiError } from '@/shared/lib/api-error'

import {
  itemsRepository,
  type Event,
  type EventItem,
  type EventItemChanges,
  type ItemField,
  type LooseNameLink,
  type NewItemInput,
} from '../api'
import { fieldKey, FieldWriteError, NewItemAudienceError, type FieldWrites } from '../item-draft'
import { onEventWriteRefused } from './use-event'
import { groupEventsQueryKey } from './use-group-events'
import { participantsQueryKey } from './use-participants'
import { scheduleQueryKey } from './use-schedule'

/**
 * What the editor's button does: "Salvar" (or "Criar item") saves the item as it is; "Publicar",
 * on an item in Draft, saves it and then publishes it.
 */
export type SaveAction = 'save' | 'saveAndPublish'

/**
 * A save from the editor: the item's own payload, its Fields' writes, and its action. Editing an
 * item, `added` takes the ids of the new Fields as they are added, for a save that fails halfway.
 */
export type ItemSave<Input> = {
  input: Input
  fields: FieldWrites
  action: SaveAction
  added?: Map<string, number>
}

/** Whether the editor offers Fields of people (PROJ-201). */
export const peopleFieldsAvailable = () => itemsRepository.peopleFieldsAvailable()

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
 * Deletes the new Fields a failed save already added and that were taken out of the editor since:
 * with no item to compare with, nothing else would. One already gone is as wanted.
 */
async function removeTakenOut(
  eventId: number,
  itemId: number,
  { add }: FieldWrites,
  added: Map<string, number>,
) {
  for (const [key, fieldId] of [...added]) {
    if (add.some((field) => field.key === key)) continue
    await itemsRepository.removeField(eventId, itemId, fieldId).catch((error: unknown) => {
      if (!(error instanceof ApiError && error.code === 'NOT_FOUND')) throw error
    })
    added.delete(key)
  }
}

/**
 * The item a save already created: the new Fields added, by key, and whether a chosen list was
 * sent for it (`pending` until one is saved; `none` again once "Todos" is saved over it).
 */
type CreatedItem = {
  item: EventItem
  added: Map<string, number>
  list: 'none' | 'pending' | 'saved'
}

/**
 * "Criar item": born published in a Draft Event and in Draft in a published one, always for "Todos"
 * (the API takes no Audience there), then its Audience, its Fields and, from "Publicar", its
 * publishing. No Participant sees it before that: a chosen list that fails to save throws a
 * `NewItemAudienceError` and publishes nothing. When a write fails after the item was created,
 * saving again edits that item and the Fields already added, never creating them twice, and deletes
 * those taken out since; the schedule is read again either way.
 */
export function useCreateItem(eventId: number) {
  const client = useQueryClient()
  const invalidateSchedule = useInvalidateSchedule(eventId)
  const created = useRef<CreatedItem | null>(null)
  /** Edits the item created; while its chosen list is not known to be saved, a failure says so. */
  const write = async (item: CreatedItem, changes: EventItemChanges) => {
    if (changes.audience?.kind === 'SELECTED' && item.list === 'none') item.list = 'pending'
    try {
      await itemsRepository.update(eventId, item.item.id, changes)
      if (changes.audience) item.list = changes.audience.kind === 'ALL' ? 'none' : 'saved'
    } catch (error) {
      if (item.list !== 'pending' || changes.audience?.kind !== 'SELECTED') throw error
      onEventWriteRefused(client, eventId, error, { keepForm: true })
      throw new NewItemAudienceError(error, { created: 'yes' })
    }
  }
  return useMutation<EventItem, unknown, ItemSave<NewItemInput>>({
    mutationFn: async ({ input: { audience, ...input }, fields, action }) => {
      if (!created.current) {
        const item = await itemsRepository.create(eventId, input).catch((error: unknown) => {
          const lost = error instanceof ApiError && error.code === 'NETWORK'
          throw audience && lost ? new NewItemAudienceError(error, { created: 'maybe' }) : error
        })
        created.current = { item, added: new Map(), list: 'none' }
        if (audience) await write(created.current, { audience })
      } else {
        // "Todos" goes only over a list sent before: another Owner may have chosen one meanwhile.
        const everyone = created.current.list !== 'none' && { audience: { kind: 'ALL' as const } }
        await write(created.current, { ...input, ...everyone, ...(audience && { audience }) })
      }
      const { item } = created.current
      await removeTakenOut(eventId, item.id, fields, created.current.added)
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
    mutationFn: async ({ input, fields, action, added }) => {
      if (input) await itemsRepository.update(eventId, itemId, input)
      await writeFields(eventId, itemId, fields, added)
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
