import type { GroupMember } from '@/shared/domain/group-member'
import type { Team } from '@/shared/domain/team'
import type { LocalDate, LocalTime, Period } from '@/shared/domain/local-dates'

import type {
  Audience,
  Event,
  EventItem,
  ItemField,
  Participant,
  PersonalNotesVisibility,
  Schedule,
} from './schemas'

/** A new Event's Participants as a copy of who is in these Teams (events-api PROJ-189). */
export type ParticipantsFrom = { teamIds: number[] }

/**
 * Where and when of an Event, as the Owner writes it (events-api PROJ-182), and, creating it, where
 * its Participants come from: left out, every Group member (PROJ-186).
 */
export type EventInput = {
  name: string
  place: string
  period: Period
  participantsFrom?: ParticipantsFrom
}

/** An edit: what is left out stays; the period goes whole. The Participants change on their own. */
export type EventChanges = Partial<Omit<EventInput, 'participantsFrom'>>

/** Mirrors the events-api's `events` module. */
export interface EventsRepository {
  /** The Group's Events by start date. `NOT_FOUND` for someone outside the Group. */
  listByGroup(groupId: number): Promise<Event[]>
  /**
   * `POST /groups/:id/events`: an Owner (or the Super admin) creates the Event, born in Draft, with
   * its Participants copied from the Group or from `participantsFrom`'s Teams. A Team of another
   * Group is `NOT_FOUND`, no Team at all `VALIDATION_ERROR`. `EVENT_PERIOD_INVALID` for an end
   * before the start; `VALIDATION_ERROR` names any other field in its details; `FORBIDDEN` for a
   * Viewer; `NOT_FOUND` outside the Group.
   */
  create(groupId: number, input: EventInput): Promise<Event>
  /** `GET /events/:id`: any Group member reads it. `NOT_FOUND` outside the Group. */
  get(eventId: number): Promise<Event>
  /**
   * `PATCH /events/:id`: an Owner edits name, place and period, a Finished event too. Errors as
   * `create`; `EVENT_CANCELLED` for a Cancelled one, frozen.
   */
  update(eventId: number, changes: EventChanges): Promise<Event>
  /**
   * `POST /events/:id/publish`: an Owner (or the Super admin) publishes an Event in Draft, and its
   * published items start to reach whom they reach. `EVENT_NOT_DRAFT` for one already published;
   * `EVENT_CANCELLED` for a Cancelled one; `FORBIDDEN` for a Viewer; `NOT_FOUND` outside the Group.
   */
  publish(eventId: number): Promise<Event>
  /**
   * `POST /events/:id/cancel`: an Owner (or the Super admin) cancels an Event in Draft or
   * published; it stays visible, Cancelled, and frozen, its items too. One already Cancelled is
   * `EVENT_CANCELLED`; `FORBIDDEN` for a Viewer; `NOT_FOUND` outside the Group.
   */
  cancel(eventId: number): Promise<Event>
  /**
   * `POST /events/:id/uncancel`: back to the state it was cancelled from, nothing lost. One not
   * Cancelled is `EVENT_NOT_CANCELLED`; otherwise errors as `cancel`.
   */
  uncancel(eventId: number): Promise<Event>
}

/**
 * Mirrors the events-api's Participants of an Event (PROJ-186, PROJ-190). */
export interface ParticipantsRepository {
  /**
   * Whether the Participants can be read and changed here, and chosen when creating an Event.
   * False over HTTP until the events-api has them: screens then show no Participants at all.
   */
  available(): boolean
  /** `GET /events/:id/participants`: any Group member reads it. `NOT_FOUND` outside the Group. */
  list(eventId: number): Promise<Participant[]>
  /**
   * `PUT /events/:id/participants/:userId`, no body: an Owner adds a Group member; already going,
   * nothing changes. `NOT_FOUND` for someone outside the Group; `EVENT_CANCELLED` while the Event
   * is Cancelled; `FORBIDDEN` for a Viewer.
   */
  add(eventId: number, userId: number): Promise<void>
  /**
   * `DELETE /events/:id/participants/:userId`: takes someone out; they stop seeing the items and
   * stay in the Fields of people marked as out of the Event. `NOT_FOUND` for someone not going;
   * otherwise as `add`.
   */
  remove(eventId: number, userId: number): Promise<void>
}

/**
 * The Group's people as choosing Participants needs them: the same `GET /groups/:id/members` and
 * `GET /groups/:id/teams` the groups feature reads (features do not import each other, ADR-0001).
 */
export interface GroupPeopleRepository {
  listMembers(groupId: number): Promise<GroupMember[]>
  listTeams(groupId: number): Promise<Team[]>
}

/** A place as the Owner writes it: its name and its zone, each optional, but not both empty. */
export type ItemPlaceInput = {
  name?: string | null
  timezone?: string | null
}

/**
 * An Event item as the Owner writes it (events-api PROJ-187): the date and the time are local and
 * optional, the time only with a date; the place is optional and, without a zone, the Event's applies.
 */
export type EventItemInput = {
  name: string
  date?: LocalDate | null
  time?: LocalTime | null
  place?: ItemPlaceInput | null
  /** The item's own Highlight (ADR-0021): off when creating unless asked, as it was when editing. */
  highlight?: boolean
}

/** An edit: what is left out stays, `null` clears it; the place goes whole. */
export type EventItemChanges = Partial<EventItemInput> & {
  /**
   * Who sees it (PROJ-197), only in an edit: an item is always born for "Todos que vão". A chosen
   * list goes whole, only with Participants.
   */
  audience?: Audience
}

/** A new item as the editor sends it: created, then given its Audience (`useCreateItem`). */
export type NewItemInput = EventItemInput & Pick<EventItemChanges, 'audience'>

/** A text Field as the Owner writes it (events-api PROJ-198): the Highlight is off unless asked. */
export type TextFieldInput = { type: 'TEXT'; name: string; value: string; highlight?: boolean }

/** A Field of address as the Owner writes it (events-api ADR-0021): free text, like a text Field. */
export type AddressFieldInput = Omit<TextFieldInput, 'type'> & { type: 'ADDRESS' }

/**
 * One person as a Field of people is written: a Participant by `userId`, or a loose name, each
 * with an optional Personal note (`null` or left out: none).
 */
export type FieldPersonInput =
  { userId: number; personalNote?: string | null } | { name: string; personalNote?: string | null }

/**
 * A Field of people as the Owner writes it (events-api PROJ-201, PROJ-203, PROJ-204): its
 * people in order, and who sees the Personal notes (`PRIVATE` unless asked).
 */
export type PeopleFieldInput = {
  type: 'PEOPLE'
  name: string
  highlight?: boolean
  personalNotesVisibility?: PersonalNotesVisibility
  people: FieldPersonInput[]
}

export type ItemFieldInput = TextFieldInput | AddressFieldInput | PeopleFieldInput

/** An edit of a Field: what is left out stays, the people go whole; its type never changes. */
export type ItemFieldChanges =
  | Partial<Omit<TextFieldInput, 'type'>>
  | Partial<Omit<AddressFieldInput, 'type'>>
  | Partial<Omit<PeopleFieldInput, 'type'>>

/** A loose name, exactly as the Fields have it, and the Participant who takes its place. */
export type LooseNameLink = { name: string; userId: number }

/** Mirrors the events-api's Event item writes (`/events/:id/items`). */
export interface EventItemsRepository {
  /** Whether Fields of people can be written here (events-api PROJ-201): else only text Fields. */
  peopleFieldsAvailable(): boolean
  /**
   * Whether a Field can be put in the Summary ("no Resumo", PROJ-200): true over HTTP and in the
   * mock. Where false, the editor shows no "no Resumo".
   */
  highlightAvailable(): boolean
  /**
   * Whether the item itself can be put in the Summary (ADR-0021): true over HTTP (events-api
   * PR 112) and in the mock. Where false, the editor shows no switch for the item, as an API
   * that refuses `highlight` in the item's POST and PATCH answers "Dados inválidos.".
   */
  itemHighlightAvailable(): boolean
  /**
   * Whether a Field of people takes Personal notes and who sees them (PROJ-204): true over HTTP
   * and in the mock. Where false, the editor shows only the people.
   */
  personalNotesAvailable(): boolean
  /**
   * `POST /events/:id/items`: an Owner (or the Super admin) creates the item, born published in a
   * Draft Event and in Draft in a published one (PROJ-194). `EVENT_ITEM_TIME_WITHOUT_DATE` for a
   * time with no date; `VALIDATION_ERROR` for a blank name, an empty place or an Audience (it is
   * born for "Todos que vão"); `EVENT_CANCELLED` while the Event is Cancelled; `FORBIDDEN` for a
   * Viewer; `NOT_FOUND` outside the Group.
   */
  create(eventId: number, input: EventItemInput): Promise<EventItem>
  /**
   * `PATCH /events/:id/items/:itemId`. Errors as `create`; `NOT_A_PARTICIPANT` for someone chosen
   * in the Audience who is not going; an item of another Event is `NOT_FOUND`; a Cancelled item,
   * frozen, `EVENT_ITEM_CANCELLED`.
   */
  update(eventId: number, itemId: number, changes: EventItemChanges): Promise<EventItem>
  /** `DELETE /events/:id/items/:itemId`, in Draft or published. Errors as `update`. */
  remove(eventId: number, itemId: number): Promise<void>
  /**
   * `POST …/items/:itemId/publish` (PROJ-194): an item in Draft starts to reach whom it reaches.
   * Any other is `EVENT_ITEM_NOT_DRAFT`; otherwise errors as `update`.
   */
  publish(eventId: number, itemId: number): Promise<EventItem>
  /**
   * `POST …/items/:itemId/cancel` (PROJ-195): a published item stays in the schedule as
   * `CANCELLED`, frozen. A Draft is `EVENT_ITEM_NOT_PUBLISHED` (it is deleted instead); otherwise
   * errors as `update`.
   */
  cancel(eventId: number, itemId: number): Promise<EventItem>
  /**
   * `POST …/items/:itemId/uncancel` (PROJ-195): back to published. One not Cancelled is
   * `EVENT_ITEM_NOT_CANCELLED`; otherwise errors as `update`.
   */
  uncancel(eventId: number, itemId: number): Promise<EventItem>
  /**
   * `POST /events/:id/items/:itemId/fields` (PROJ-198): adds a Field at the end of the item's.
   * `VALIDATION_ERROR` names a blank or long name, a long value or another type, and, in a Field
   * of people, a blank or long loose name, a long Personal note or someone twice (PROJ-203);
   * `NOT_A_PARTICIPANT` for a User not going who was not in the Field already (PROJ-201);
   * `FORBIDDEN` for a Viewer; `NOT_FOUND` for an item of another Event.
   */
  addField(eventId: number, itemId: number, input: ItemFieldInput): Promise<ItemField>
  /**
   * `PATCH …/fields/:fieldId`: name, value or Highlight (PROJ-200); of a Field of people, its
   * people (whole) and who sees the Personal notes, never a value. Errors as `addField`; a Field
   * of another item is `NOT_FOUND`.
   */
  updateField(
    eventId: number,
    itemId: number,
    fieldId: number,
    changes: ItemFieldChanges,
  ): Promise<ItemField>
  /** `DELETE …/fields/:fieldId`. Errors as `updateField`. */
  removeField(eventId: number, itemId: number, fieldId: number): Promise<void>
  /**
   * `PUT …/fields/order`: the item's Fields in the order given, every one of them once, or else
   * `VALIDATION_ERROR`.
   */
  orderFields(eventId: number, itemId: number, fieldIds: number[]): Promise<void>
  /**
   * `PUT /events/:id/items/order`: the items of one group where the time does not decide (the
   * General info, one day with no time, one day at the same time), all of them, in the new order.
   * Only the production sees that Change: it marks nothing for the Participants. A repeated or
   * missing id is `VALIDATION_ERROR`; items of more than one group, `EVENT_ITEM_ORDER_MIXED`; one
   * left out (also when it came meanwhile), `EVENT_ITEM_ORDER_INCOMPLETE`; one of another Event,
   * `NOT_FOUND`; otherwise errors as `create`. The API answers the schedule without its marks, so
   * the app reads it again instead.
   */
  orderItems(eventId: number, itemIds: number[]): Promise<void>
  /**
   * `POST /events/:id/loose-names/link` (PROJ-208): the Participant takes the place of the loose
   * name in every Field of people of the Event that has it, those of Drafts and of Cancelled items
   * too, all or none; where they already are, the name just leaves. The Personal note of the
   * name goes to them, below theirs (PROJ-204). Answers only the Fields changed.
   * `NOT_A_PARTICIPANT` for someone not going; `PERSONAL_NOTES_TOO_LONG` for two notes that do not
   * fit in one, linking nothing; `NOT_FOUND` for a name in no Field;
   * `EVENT_CANCELLED` while the Event is Cancelled; `FORBIDDEN` for a Viewer.
   */
  linkLooseName(eventId: number, link: LooseNameLink): Promise<ItemField[]>
}

/** Mirrors the events-api's `GET /events/:id/schedule`. */
export interface ScheduleRepository {
  /**
   * For any Group member and the Super admin (PROJ-187), only the items that reach them: all for
   * the production, none for a Viewer who does not go or of an Event in Draft. The marks of where
   * and when come for everyone (PROJ-202). `NOT_FOUND` for someone outside the Group.
   */
  get(eventId: number): Promise<Schedule>
  /**
   * `POST /events/:id/last-seen` (PROJ-202): marks the Last seen up to the `seenUpTo` of a read,
   * never back; what changed before it stops being marked in the next read. Who saw more on
   * another device keeps that one: the API answers where it stands, which the app has no use for.
   */
  markSeen(eventId: number, seenUpTo: string): Promise<void>
}
