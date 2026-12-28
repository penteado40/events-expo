import { canEditEvent, type GroupRole } from '@/shared/domain/group-role'
import { joinNames, plural } from '@/shared/domain/plural'
import { timeAgo } from '@/shared/domain/relative-time'
import { uniqueAscending } from '@/shared/domain/user-ids'
import type { Tone } from '@/shared/theme'

import type { Event, EventItem } from './schemas'
import type { ItemSince } from './since-last-seen'

/** An Event item's state (events-api PROJ-194, PROJ-195). */
export type ItemState = EventItem['state']

/**
 * How an item's state is marked wherever the item shows (the Timeline, its actions, the Event's
 * schedule in short): its badge, the badge's tone and the word read out after its name. A
 * published item has none; a Cancelled one also has its name struck.
 */
/** The Draft badge where the item itself is open (editor, actions sheet): it says who sees it. */
export const DRAFT_BADGE = 'RASCUNHO · só Owners veem'

export const ITEM_STATE_MARKS: Record<
  ItemState,
  { badge: string; tone: Tone; spoken: string } | null
> = {
  DRAFT: { badge: 'RASCUNHO', tone: 'gold', spoken: 'rascunho' },
  PUBLISHED: null,
  CANCELLED: { badge: 'CANCELADO', tone: 'red', spoken: 'cancelado' },
}

/**
 * The badge of the state the item had at the Last seen, struck: "RASCUNHO" once published,
 * "CANCELADO" once uncancelled. An item with a badge of its own now shows only that one.
 */
export const oldStateMark = ({ state, since }: { state: ItemState; since: ItemSince | null }) =>
  since?.kind === 'changed' && since.state && !ITEM_STATE_MARKS[state]
    ? ITEM_STATE_MARKS[since.state]
    : null

/** What the item's actions offer, by its state, to who writes the Event's items. */
export type ItemActions = {
  edit: boolean
  publish: boolean
  cancel: boolean
  uncancel: boolean
  delete: boolean
}

const NO_ACTIONS: ItemActions = {
  edit: false,
  publish: false,
  cancel: false,
  uncancel: false,
  delete: false,
}

/**
 * The item's actions (D-AcoesItem) for a person in the Group, by the Event and the item. Only
 * Owners and the Super admin write items, and not in a Cancelled Event, frozen items and all; a
 * Viewer, a Participant or not, only reads. A Finished event is still edited. In Draft, an item is
 * edited, published or deleted; published, edited or cancelled; Cancelled, frozen, only
 * uncancelled. Deleting is for an item in Draft, and for any item of an Event in Draft, which
 * nobody sees yet (there items are born published); a published item the Group sees is cancelled
 * instead, kept visible with its badge. The API also deletes a published item. The app only hides
 * actions: the API decides.
 */
export function itemActions(
  role: GroupRole,
  event: Pick<Event, 'state' | 'cancelled'>,
  item: ItemState,
): ItemActions {
  if (!canEditEvent(role, event)) return NO_ACTIONS
  return {
    edit: item !== 'CANCELLED',
    publish: item === 'DRAFT',
    cancel: item === 'PUBLISHED',
    uncancel: item === 'CANCELLED',
    delete: item === 'DRAFT' || (item === 'PUBLISHED' && event.state === 'DRAFT'),
  }
}

/** Whether the item offers any action, and so opens its actions sheet. */
export const hasActions = (actions: ItemActions) => Object.values(actions).some(Boolean)

/**
 * Who changed the item last and when, for everyone who sees it (story 45): "Alterado por Bruno
 * Reis há 2 h", or "Alterado há 2 h" for a write by no User (a platform script). `null` while the
 * API does not send when (the schedule has no authorship yet, events-api ADR-0013).
 */
export function lastChangeText(
  item: Pick<EventItem, 'updatedAt' | 'updatedBy'>,
  now: Date,
): string | null {
  if (!item.updatedAt) return null
  const by = item.updatedBy ? ` por ${item.updatedBy.name}` : ''
  return `Alterado${by} ${timeAgo(item.updatedAt, now)}`
}

/**
 * The mark of who sees the item, for the production that sees every item (story 74): none for
 * "Todos que vão"; a chosen list, "SÓ 3 PESSOAS", by how many it reaches, as "Quem vê" counts
 * them: the chosen (all going: leaving the Event takes them out) and, each once, whoever going is
 * in a Field of people of the item (never a loose name). None either where the Audience is not told.
 * A list emptied by the last one leaving the Event (PROJ-362) asks for another choice, in gold like
 * the Draft: "SÓ A PRODUÇÃO VÊ", or "ESCOLHA QUEM VÊ" while someone still sees it from a Field of
 * people. Where the item is frozen (`canChoose` off), it only says who sees it, neutral.
 */
export function audienceMark(
  { audience, fields }: Pick<EventItem, 'audience' | 'fields'>,
  { canChoose = true }: { canChoose?: boolean } = {},
): { badge: string; tone: Tone; spoken: string } | null {
  const reach = reachOf({ audience, fields })
  if (!reach || reach === 'ALL') return null
  const n = reach.length
  const spoken = n === 0 ? 'só a produção vê' : `só ${peopleSeeing(n)}`
  if (emptied(audience) && canChoose) {
    return {
      badge: n === 0 ? 'SÓ A PRODUÇÃO VÊ' : 'ESCOLHA QUEM VÊ',
      tone: 'gold',
      spoken: `${spoken}, escolha de novo quem vê`,
    }
  }
  // Neutral, like the Event items: it says who, not a state.
  return {
    badge: n === 0 ? 'SÓ A PRODUÇÃO VÊ' : `SÓ ${plural(n, 'pessoa', 'pessoas').toUpperCase()}`,
    tone: 'gray',
    spoken,
  }
}

type SeenBy = Parameters<typeof reachOf>[0]

/** A chosen list with nobody: the last one chosen left the Event (PROJ-362). */
const emptied = (audience: SeenBy['audience']) =>
  audience?.kind === 'SELECTED' && audience.userIds.length === 0

/**
 * Who sees an item whose chosen list was emptied, for the production to choose again; `null` for
 * any other. Whoever is in a Field of people still sees it, once it and the Event are published.
 */
export function emptiedAudienceText(
  { audience, fields }: SeenBy,
  { published = true }: { published?: boolean } = {},
): string | null {
  if (!emptied(audience)) return null
  const inFields = !!reachOf({ audience, fields })?.length
  const who = inFields ? 'só a produção e quem está num Field de pessoas' : 'só a produção'
  const sees = published ? (inFields ? 'veem' : 'vê') : inFields ? 'verão' : 'verá'
  return `Quem foi escolhido saiu do Event: ${published ? '' : 'ao publicar, '}${who} ${sees} o item.`
}

/**
 * Whom an item reaches: every Participant (`ALL`), or these Users, ascending: the chosen and, each
 * once, whoever going is in a Field of people of it. `null` where the Audience is not told.
 */
export type Reach = 'ALL' | number[]

export function reachOf({
  audience,
  fields,
}: {
  audience?: { kind: 'ALL' } | { kind: 'SELECTED' | 'ALL'; userIds: number[] } | null
  fields: readonly {
    type: string
    people?: readonly { userId: number | null; outOfEvent: boolean }[]
  }[]
}): Reach | null {
  if (!audience) return null
  if (audience.kind === 'ALL' || !('userIds' in audience)) return 'ALL'
  const inFields = fields.flatMap((f) =>
    (f.people ?? []).flatMap((p) => (p.userId !== null && !p.outOfEvent ? [p.userId] : [])),
  )
  return uniqueAscending([...audience.userIds, ...inFields])
}

export const sameReach = (a: Reach | null, b: Reach | null) =>
  JSON.stringify(a) === JSON.stringify(b)

/** Up to how many people are named when who sees the item changed; more are only counted. */
const NAMED_MAX = 3

/**
 * Before publishing an item that someone else made reach others: who sees it now, by name when few
 * and known (`people`), to press again.
 */
export function audienceChangedText(
  reach: Reach,
  people: readonly { userId: number; name: string }[] = [],
): string {
  const again = 'Toque em Publicar de novo para confirmar.'
  if (reach === 'ALL') return `Quem vê mudou: agora todos que vão veem. ${again}`
  if (reach.length === 0) return `Quem vê mudou: agora só a produção vê. ${again}`
  const names = reach.flatMap((id) => people.find((p) => p.userId === id)?.name ?? [])
  const named = names.length === reach.length && names.length > 0 && names.length <= NAMED_MAX
  const who = named
    ? `${joinNames(names)} ${names.length === 1 ? 'vê' : 'veem'}`
    : peopleSeeing(reach.length)
  return `Quem vê mudou: agora só ${who}. ${again}`
}

/**
 * The discreet sign, for the production only, that the item itself is in the Resumo (its own
 * Highlight, ADR-0021): "NO RESUMO". Neutral like the audience's; none when it is not.
 */
export function highlightMark({
  highlight,
}: Pick<EventItem, 'highlight'>): { badge: string; tone: Tone; spoken: string } | null {
  return highlight ? { badge: 'NO RESUMO', tone: 'gray', spoken: 'no Resumo' } : null
}

/** How many see an item: "1 pessoa vê", "3 pessoas veem". */
export const peopleSeeing = (n: number) =>
  `${plural(n, 'pessoa', 'pessoas')} ${n === 1 ? 'vê' : 'veem'}`
