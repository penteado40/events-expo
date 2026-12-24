import { z } from 'zod'

import { groupMemberSchema } from '@/shared/domain/group-member'
import { localDateSchema, localTimeSchema, periodSchema } from '@/shared/domain/local-dates'

/**
 * An Event as `GET /groups/:id/events` lists it (events-api PROJ-182): where (free text, a city or
 * a venue) and when (local dates in its default timezone), its state, and whether the requester is
 * a Participant. Every Group member sees every Event's where and when, Drafts included. The API
 * also sends `isFinished`, `createdAt` and `updatedAt`; the app works out a Finished event itself
 * (`isFinished` in local-dates) and drops the rest.
 */
const eventObjectSchema = z.object({
  id: z.number().int(),
  groupId: z.number().int(),
  name: z.string(),
  place: z.string(),
  period: periodSchema,
  /** A Cancelled Event keeps the state it was cancelled from (see `fromApiEvent`). */
  state: z.enum(['DRAFT', 'PUBLISHED']),
  /**
   * Cancelled sits beside the state: un-cancelling returns the Event to it. The API does not send
   * it as a state of its own (`fromApiEvent`); the list leaves it out (`false`).
   */
  cancelled: z.boolean().default(false),
  /**
   * Whether the requester is a Participant. `null` where the API does not say, shown as neither
   * going nor "você não vai": `GET /events/:id` for the Super admin, or a list of Events from an
   * events-api older than PROJ-265, which added it there (always `false` for the Super admin).
   */
  isParticipant: z.boolean().nullable().default(null),
})

/**
 * The events-api's own shape (PROJ-230, PROJ-222) put into the app's: a Cancelled Event comes as
 * `state: 'CANCELLED'`, without the state it was cancelled from, and is read as a Cancelled
 * published Event; `GET /events/:id` says whether the requester goes in `membership.isParticipant`
 * (`null` for the Super admin, who has no Membership). The mock already answers in the app's shape.
 */
function fromApiEvent(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw
  const event = { ...(raw as Record<string, unknown>) }
  if (event.state === 'CANCELLED') {
    event.state = 'PUBLISHED'
    event.cancelled = true
  }
  if ('membership' in event) {
    const membership = event.membership as { isParticipant?: unknown } | null
    event.isParticipant = membership?.isParticipant ?? null
    delete event.membership
  }
  return event
}

export const eventSchema = z.preprocess(fromApiEvent, eventObjectSchema)

export type Event = z.infer<typeof eventSchema>

/**
 * When an Event item starts, as the place tells it (events-api PROJ-187, ADR-0016): the date, the
 * time (`null` when only the day is known: "a definir") and the zone of its place or else the
 * Event's. Never converted: the zone only labels the time.
 */
export const itemWhenSchema = z.object({
  date: localDateSchema,
  time: localTimeSchema.nullable(),
  timezone: z.string().min(1),
})

export type ItemWhen = z.infer<typeof itemWhenSchema>

/**
 * Where an Event item happens: the place's name and its zone, each optional; no zone of its own
 * means the Event's. The address is a Field of the item (`ADDRESS`, events-api ADR-0021).
 */
export const itemPlaceSchema = z.object({
  name: z.string().nullable(),
  timezone: z.string().nullable(),
})

export type ItemPlace = z.infer<typeof itemPlaceSchema>

/**
 * A text Field of an Event item (events-api PROJ-198, PROJ-200): a name and a value (obs,
 * contatos, voltagem, o que levar; a list, a phone or a link are text too), and the Highlight that
 * takes it to the Summary ("no Resumo").
 */
export const textFieldSchema = z.object({
  id: z.number().int(),
  type: z.literal('TEXT'),
  name: z.string(),
  value: z.string(),
  highlight: z.boolean(),
})

export type TextField = z.infer<typeof textFieldSchema>

/**
 * A Field of address of an Event item (events-api ADR-0021): free text, no coordinates, with the
 * action "Abrir no mapa" in the app. It takes the Highlight like any Field.
 */
export const addressFieldSchema = textFieldSchema.extend({ type: z.literal('ADDRESS') })

export type AddressField = z.infer<typeof addressFieldSchema>

/** Who sees the Personal notes of a Field of people: each their own, or everyone the item reaches. */
export const personalNotesVisibilitySchema = z.enum(['PRIVATE', 'ALL'])

export type PersonalNotesVisibility = z.infer<typeof personalNotesVisibilitySchema>

/**
 * One person in a Field of people (events-api PROJ-201, PROJ-203; the Personal note, PROJ-204, and
 * who left the Event are not sent there yet): a Participant (`userId`), or a loose name of someone
 * with no login (`userId: null`), which only shows there. `outOfEvent` marks a User who stopped being a
 * Participant and stays in the Field until the production takes them out.
 */
export const fieldPersonSchema = z.object({
  userId: z.number().int().nullable(),
  name: z.string(),
  personalNote: z.string().nullable().default(null),
  outOfEvent: z.boolean().default(false),
})

export type FieldPerson = z.infer<typeof fieldPersonSchema>

/**
 * A Field of people (carros, quartos): its people in the production's order, each with a Personal
 * note, seen only by that person and the production unless the Field shows them to everyone.
 */
export const peopleFieldSchema = z.object({
  id: z.number().int(),
  type: z.literal('PEOPLE'),
  name: z.string(),
  highlight: z.boolean(),
  personalNotesVisibility: personalNotesVisibilitySchema.default('PRIVATE'),
  people: z.array(fieldPersonSchema),
})

export type PeopleField = z.infer<typeof peopleFieldSchema>

/**
 * A Field as the events-api sends it (PROJ-198, PROJ-201, PROJ-203): `kind` instead of `type`, and
 * one `value`, the text of a TEXT Field or the people of a PEOPLE one (`{ userId, name }` or a
 * loose `{ name }`), and its Highlight (PROJ-200), off where it is not sent. It has no Personal
 * notes or out-of-Event mark yet (PROJ-204, PROJ-205), so they come off: no notes, nobody out of
 * the Event. What already has the app's shape (the mock) passes through.
 */
function fromApiField(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null || !('kind' in raw)) return raw
  const { kind, value, ...rest } = raw as Record<string, unknown>
  if (kind === 'TEXT' || kind === 'ADDRESS') return { highlight: false, ...rest, type: kind, value }
  if (kind === 'PEOPLE') {
    const people = Array.isArray(value)
      ? value.map((person: object) => ({
          userId: null,
          personalNote: null,
          outOfEvent: false,
          ...person,
        }))
      : value
    return { highlight: false, ...rest, type: 'PEOPLE', people }
  }
  return raw
}

/** A Field of an Event item: of one type, text, address or people. */
export const itemFieldSchema = z.preprocess(
  fromApiField,
  z.discriminatedUnion('type', [textFieldSchema, addressFieldSchema, peopleFieldSchema]),
)

export type ItemField = z.infer<typeof itemFieldSchema>

/**
 * Who an Event item reaches (events-api PROJ-197, PROJ-199; its schedule does not send it yet):
 * `ALL`, "Todos que vão", follows the Participants; `SELECTED` is a list of people that does not
 * change on its own (only leaving the Event takes someone out). Teams are copied into it, never
 * kept. Whoever is in a Field of people of the item is reached too, on top of it.
 */
export const audienceSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('ALL') }),
  z.object({ kind: z.literal('SELECTED'), userIds: z.array(z.number().int()) }),
])

export type Audience = z.infer<typeof audienceSchema>

/**
 * The Author of a write (events-api ADR-0013): a User, by id and name. The API records it on every
 * row but does not send it yet; the shape is the one the ADR expects.
 */
export const authorSchema = z.object({ id: z.number().int(), name: z.string() })

export type Author = z.infer<typeof authorSchema>

/** Someone of a Field of people as the reader saw them: a User, or a loose name. */
export const personSeenSchema = z.object({ userId: z.number().int().nullable(), name: z.string() })

export type PersonSeen = z.infer<typeof personSeenSchema>

/**
 * A Field as the reader saw it at their Last seen, where it differs now (events-api PROJ-202,
 * PROJ-207; the shape is the app's, the API does not send it yet): a text or address Field's
 * value, `null` when the Field was not there; a Field of people's people, none when it was not.
 */
export const fieldSeenSchema = z.object({
  id: z.number().int(),
  value: z.string().nullable().optional(),
  people: z.array(personSeenSchema).optional(),
})

export type FieldSeen = z.infer<typeof fieldSeenSchema>

/**
 * What the reader saw of an item at their Last seen, only where it differs now (the net
 * difference, PROJ-202): its name, when (`null`, in the General info), its place's name and its
 * Fields. Left out where nothing changed.
 */
export const itemSeenSchema = z.object({
  name: z.string().optional(),
  when: itemWhenSchema.nullable().optional(),
  place: z.string().nullable().optional(),
  fields: z.array(fieldSeenSchema).optional(),
})

export type ItemSeen = z.infer<typeof itemSeenSchema>

/**
 * An Event item as the schedule shows it and a write returns it (PROJ-187). `when` is `null` for an
 * item of the General info (no date). The API also sends `eventId` and `createdAt` on a write; the
 * app drops them.
 */
export const eventItemSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  when: itemWhenSchema.nullable(),
  place: itemPlaceSchema.nullable(),
  /**
   * Born published in a Draft Event and in Draft in a published one (PROJ-194); a published item
   * is Cancelled until uncancelled, back to published (PROJ-195).
   */
  state: z.enum(['DRAFT', 'PUBLISHED', 'CANCELLED']),
  /**
   * The item's own Highlight (events-api ADR-0021): it takes the item to the Summary even with no
   * Field in Highlight. Independent of the Fields' Highlights; off where the API does not send it.
   */
  highlight: z.boolean().default(false),
  /** In the production's order; none while the API does not send them (PROJ-198). */
  fields: z.array(itemFieldSchema).default([]),
  /** "Todos que vão" while the API does not send it (PROJ-197). */
  audience: audienceSchema.default({ kind: 'ALL' }),
  /**
   * When the item was last written (ISO 8601): the events-api sends it on a write, not yet in the
   * schedule (the mock does, shape assumed); `null` while it does not.
   */
  updatedAt: z.string().nullable().default(null),
  /**
   * Who wrote it last (ADR-0013), `null` for a write by no User (a platform script) and while the
   * API does not send it.
   */
  updatedBy: authorSchema.nullable().default(null),
  /**
   * Since the reader's Last seen (PROJ-207, PROJ-209), the item started reaching them, or was a
   * Draft then: "NOVO", never struck. Only in the schedule; absent where the API does not say.
   */
  isNew: z.boolean().optional(),
  /** What the reader saw last, where it changed since their Last seen (PROJ-202). */
  seen: itemSeenSchema.optional(),
})

export type EventItem = z.infer<typeof eventItemSchema>

/** Where and when of the Event as the reader saw them at their Last seen, where they differ now. */
export const eventSeenSchema = z.object({
  place: z.string().optional(),
  period: periodSchema.optional(),
})

export type EventSeen = z.infer<typeof eventSeenSchema>

/**
 * `GET /events/:id/schedule` (PROJ-187): the General info (items with no date, in the production's
 * order) and the Timeline (only the days with items, in date order, those outside the period too).
 * With the Last seen (PROJ-202, PROJ-207; shape assumed, the events-api does not send it yet): the
 * read's `seenUpTo`, which opening the Event marks; the items that stopped reaching the reader
 * since, as they saw them (`removed`, the ghosts); and where and when of the Event as they saw them.
 */
export const scheduleSchema = z.object({
  generalInfo: z.array(eventItemSchema),
  timeline: z.array(z.object({ date: localDateSchema, items: z.array(eventItemSchema) })),
  seenUpTo: z.string().optional(),
  removed: z.array(eventItemSchema).optional(),
  eventSeen: eventSeenSchema.optional(),
})

export type Schedule = z.infer<typeof scheduleSchema>

/**
 * A Participant as `GET /events/:id/participants` lists them (events-api PROJ-186): name, phone and
 * role in the Group now, `null` for someone who is no longer a Group member.
 */
export const participantSchema = z.object({
  userId: z.number().int(),
  name: z.string(),
  phone: z.string(),
  role: groupMemberSchema.shape.role.nullable(),
})

export type Participant = z.infer<typeof participantSchema>
