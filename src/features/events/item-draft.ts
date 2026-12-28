import { dateFromTyping, timeFromTyping, typedDate } from '@/shared/domain/local-dates'
import { joinPersonalNotes } from '@/shared/domain/personal-note'
import type { Team } from '@/shared/domain/team'
import { uniqueAscending } from '@/shared/domain/user-ids'
import { ApiError } from '@/shared/lib/api-error'

import type {
  EventItemChanges,
  FieldPersonInput,
  ItemFieldChanges,
  ItemFieldInput,
  ItemPlaceInput,
  NewItemInput,
} from './repository'
import type { Audience, EventItem, ItemField, PersonalNotesVisibility } from './schemas'

/**
 * A Field of one text value as the editor holds it, a text Field or a Field of address
 * (ADR-0021): `key` names it on screen (`field-<id>` for one the item has, `new-<n>` for one added
 * here), `id` is the API's, `null` until it is saved.
 */
export type ValueFieldDraft = {
  type: 'TEXT' | 'ADDRESS'
  key: string
  id: number | null
  name: string
  value: string
  highlight: boolean
}

/**
 * One person of a Field of people in the editor: `key` names them in the Field (`user-<id>` for a
 * Participant, `name-<n>` for a loose name, `userId: null`), with their Personal note as typed.
 */
export type PersonDraft = {
  key: string
  userId: number | null
  name: string
  note: string
  /** A User no longer a Participant, kept in the Field until taken out ("fora do Event"). */
  outOfEvent: boolean
}

/** A Field of people (carros, quartos) in the editor: its people in order and who sees the notes. */
export type PeopleFieldDraft = {
  type: 'PEOPLE'
  key: string
  id: number | null
  name: string
  highlight: boolean
  visibility: PersonalNotesVisibility
  people: PersonDraft[]
}

export type FieldDraft = ValueFieldDraft | PeopleFieldDraft

/** A Participant as a Field of people takes them: who and their name. */
export type PersonChoice = { userId: number; name: string }

/**
 * "Quem vê" as the editor holds it: "Todos que vão" (`ALL`) or the chosen list (`SELECTED`). The
 * list (User ids, ascending) is kept while "Todos" is on, so switching back finds it as it was;
 * only `SELECTED` sends it.
 */
export type AudienceDraft = { kind: Audience['kind']; userIds: number[] }

/**
 * The item draft (PRD, pure modules): the editor's state of an Event item, its name, date, time,
 * place, Fields in the editor's order and Audience. The date is typed `DD/MM/AAAA` and the time
 * `HH:mm`, both local to the place, never converted.
 */
export type ItemDraft = {
  name: string
  date: string
  time: string
  placeName: string
  /** The place's own IANA zone; `null` means the Event's. */
  placeTimezone: string | null
  /** The item's own "No Resumo" (ADR-0021), apart from its Fields'. */
  highlight: boolean
  fields: FieldDraft[]
  /**
   * The keys of the new Fields taken out here, never given to another: a save that failed may have
   * added them already.
   */
  removedKeys?: string[]
  /** `null` while the item's Audience is not told (a read saved by an older app): never sent. */
  audience: AudienceDraft | null
}

/**
 * What is wrong with each input, with each Field (`field:<key>`), or with the save as a whole
 * (`form`).
 */
export type ItemDraftErrors = Partial<
  Record<Exclude<keyof ItemDraft, 'fields' | 'removedKeys'> | 'form' | `field:${string}`, string>
>

/** Where the editor shows what is wrong with one Field. */
export const fieldErrorKey = (key: string) => `field:${key}` as const

/** Typing in a Field: its name or, of a text Field, its value. */
export type FieldTextChanges = Partial<Pick<ValueFieldDraft, 'name' | 'value'>>

const NAME_MAX = 200
const PLACE_NAME_MAX = 200
const ADDRESS_MAX = 500
const FIELD_NAME_MAX = 100
const FIELD_VALUE_MAX = 2000
const LOOSE_NAME_MAX = 100
const PERSONAL_NOTE_MAX = 500

const MESSAGES = {
  nameMissing: 'Informe o nome do item.',
  nameLong: `Use um nome de até ${NAME_MAX} caracteres.`,
  notADate: 'Use uma data como 21/11/2026.',
  notATime: 'Use uma hora como 16:00.',
  timeWithoutDate: 'Para pôr a hora, informe o dia.',
  placeNameLong: `Use até ${PLACE_NAME_MAX} caracteres.`,
  addressLong: `Use um endereço de até ${ADDRESS_MAX} caracteres.`,
  fieldNameMissing: 'Dê um nome ao Field.',
  fieldNameLong: `Use um nome de até ${FIELD_NAME_MAX} caracteres.`,
  fieldValueLong: `Use um valor de até ${FIELD_VALUE_MAX} caracteres.`,
  looseNameLong: `Use um nome solto de até ${LOOSE_NAME_MAX} caracteres.`,
  personalNoteLong: `Use uma nota de até ${PERSONAL_NOTE_MAX} caracteres.`,
  fieldRefused: 'Confira o nome e o valor do Field.',
  notAParticipant:
    'Alguém deste Field não vai mais ao Event. Abra o item de novo para ver quem e tire a pessoa.',
  audienceNobody: 'Escolha quem vê, ou marque Todos.',
  audienceNotAParticipant:
    'Alguém escolhido em Quem vê não vai mais ao Event. Tire a pessoa marcada e salve de novo.',
  createdForEveryone:
    'O item foi criado, mas Quem vê não foi salvo e pode estar em Todos. Por enquanto só os Owners veem o item. Tente de novo.',
  maybeCreatedForEveryone:
    'O item pode ter sido criado em Todos. Confira a programação antes de salvar de novo.',
  createdNotAParticipant:
    'O item foi criado, mas Quem vê não foi salvo e pode estar em Todos: alguém escolhido não vai mais ao Event. Tire a pessoa marcada e tente de novo.',
  saveFailed: 'Não foi possível salvar. Tente de novo.',
}

/** How long the value of a text Field and of an address Field may be, and what to say past it. */
const VALUE_LIMITS = {
  TEXT: { max: FIELD_VALUE_MAX, message: MESSAGES.fieldValueLong },
  ADDRESS: { max: ADDRESS_MAX, message: MESSAGES.addressLong },
} as const

/** The draft as it opens: empty for a new item, or the item as it is. */
export function initialItemDraft(item?: EventItem): ItemDraft {
  return {
    name: item?.name ?? '',
    date: item?.when ? typedDate(item.when.date) : '',
    time: item?.when?.time ?? '',
    placeName: item?.place?.name ?? '',
    placeTimezone: item?.place?.timezone ?? null,
    highlight: item?.highlight ?? false,
    fields: (item?.fields ?? []).map(fieldDraft),
    audience: item ? audienceDraft(item.audience) : { kind: 'ALL', userIds: [] },
  }
}

function audienceDraft(audience: Audience | undefined): AudienceDraft | null {
  if (!audience) return null
  return audience.kind === 'ALL'
    ? { kind: 'ALL', userIds: [] }
    : { kind: 'SELECTED', userIds: uniqueAscending(audience.userIds) }
}

function fieldDraft(field: ItemField): FieldDraft {
  const { id, name, highlight } = field
  if (field.type !== 'PEOPLE') {
    return { type: field.type, key: fieldKey(id), id, name, value: field.value, highlight }
  }
  let loose = 0
  return {
    type: 'PEOPLE',
    key: fieldKey(id),
    id,
    name,
    highlight,
    visibility: field.personalNotesVisibility,
    people: field.people.map((person) => ({
      key: person.userId === null ? `name-${++loose}` : personKey(person.userId),
      userId: person.userId,
      name: person.name,
      note: person.personalNote ?? '',
      outOfEvent: person.outOfEvent,
    })),
  }
}

const personKey = (userId: number) => `user-${userId}`

/** The key of a Field the item has. */
export const fieldKey = (id: number) => `field-${id}`

/** The next `<prefix>-<n>` key among these. */
function nextKey(prefix: string, keys: string[]) {
  const pattern = new RegExp(`^${prefix}-(\\d+)$`)
  const taken = keys.map((key) => Number(key.match(pattern)?.[1] ?? 0))
  return `${prefix}-${Math.max(0, ...taken) + 1}`
}

const newFieldKey = (draft: ItemDraft) =>
  nextKey('new', [...draft.fields.map((f) => f.key), ...(draft.removedKeys ?? [])])

/** "+ Field de texto": an empty text Field at the end, out of the Resumo. */
export function addTextField(draft: ItemDraft): ItemDraft {
  const field: ValueFieldDraft = {
    type: 'TEXT',
    key: newFieldKey(draft),
    id: null,
    name: '',
    value: '',
    highlight: false,
  }
  return { ...draft, fields: [...draft.fields, field] }
}

/** "+ Field de endereço": an empty one at the end, already named "Endereço", out of the Resumo. */
export function addAddressField(draft: ItemDraft): ItemDraft {
  const field: ValueFieldDraft = {
    type: 'ADDRESS',
    key: newFieldKey(draft),
    id: null,
    name: 'Endereço',
    value: '',
    highlight: false,
  }
  return { ...draft, fields: [...draft.fields, field] }
}

/** "+ Field de pessoas": an empty one at the end, each note only for its person, out of the Resumo. */
export function addPeopleField(draft: ItemDraft): ItemDraft {
  const field: PeopleFieldDraft = {
    type: 'PEOPLE',
    key: newFieldKey(draft),
    id: null,
    name: '',
    highlight: false,
    visibility: 'PRIVATE',
    people: [],
  }
  return { ...draft, fields: [...draft.fields, field] }
}

/** Typing in a Field's name or, of a text Field, its value. */
export function editField(draft: ItemDraft, key: string, changes: FieldTextChanges): ItemDraft {
  return {
    ...draft,
    fields: draft.fields.map((f) =>
      f.key !== key
        ? f
        : f.type !== 'PEOPLE'
          ? { ...f, ...changes }
          : { ...f, name: changes.name ?? f.name },
    ),
  }
}

/** A change to the Field of people at that key; any other Field stays as it is. */
function editPeopleField(
  draft: ItemDraft,
  key: string,
  change: (field: PeopleFieldDraft) => PeopleFieldDraft,
): ItemDraft {
  return {
    ...draft,
    fields: draft.fields.map((f) => (f.key === key && f.type === 'PEOPLE' ? change(f) : f)),
  }
}

/** "+ Participant": at the end of the Field; someone already in it stays where they are. */
export function addParticipant(
  draft: ItemDraft,
  key: string,
  { userId, name }: PersonChoice,
): ItemDraft {
  return editPeopleField(draft, key, (field) =>
    field.people.some((p) => p.userId === userId)
      ? field
      : {
          ...field,
          people: [
            ...field.people,
            { key: personKey(userId), userId, name, note: '', outOfEvent: false },
          ],
        },
  )
}

/** "+ Nome solto": someone with no login, at the end; a blank name adds no one. */
export function addLooseName(draft: ItemDraft, key: string, name: string): ItemDraft {
  const trimmed = name.trim()
  if (!trimmed) return draft
  return editPeopleField(draft, key, (field) => {
    const person: PersonDraft = {
      key: nextKey(
        'name',
        field.people.map((p) => p.key),
      ),
      userId: null,
      name: trimmed,
      note: '',
      outOfEvent: false,
    }
    return { ...field, people: [...field.people, person] }
  })
}

/** "Tirar": takes someone out of the Field, out of the Event or not. */
export function removePerson(draft: ItemDraft, key: string, personKey: string): ItemDraft {
  return editPeopleField(draft, key, (field) => ({
    ...field,
    people: field.people.filter((p) => p.key !== personKey),
  }))
}

/**
 * After a loose name was linked to a Participant (PROJ-232): the same swap in every Field of the
 * draft, so saving it neither brings the name back nor takes the person out. In a Field they are
 * already in, the name leaves and its Personal note goes below theirs, as in the API (PROJ-204), or
 * a note of theirs typed and not saved yet would write over it.
 */
export function linkLooseName(draft: ItemDraft, name: string, person: PersonChoice): ItemDraft {
  const isTheName = (p: PersonDraft) => p.userId === null && p.name === name
  return {
    ...draft,
    fields: draft.fields.map((f) => {
      if (f.type !== 'PEOPLE' || !f.people.some(isTheName)) return f
      const looseNote = f.people.find(isTheName)?.note.trim() ?? ''
      const people = f.people.some((p) => p.userId === person.userId)
        ? f.people.flatMap((p) => {
            if (isTheName(p)) return []
            if (p.userId !== person.userId || !looseNote) return [p]
            return [{ ...p, note: joinPersonalNotes(p.note.trim(), looseNote) }]
          })
        : f.people.map((p) =>
            isTheName(p)
              ? { ...p, ...person, key: personKey(person.userId), outOfEvent: false }
              : p,
          )
      return { ...f, people }
    }),
  }
}

/** The same person in two lists: by their User, or by the loose name. */
const samePerson =
  (a: Pick<PersonDraft, 'userId' | 'name'>) => (b: Pick<PersonDraft, 'userId' | 'name'>) =>
    a.userId === b.userId && (a.userId !== null || a.name === b.name)

/** The editor's draft with the item it is compared with, to send only what was changed in it. */
export type OpenDraft = {
  draft: ItemDraft
  base: EventItem
  /** The last save, until the item is read after it: it may have been written, whole or in part. */
  sent?: SentSave | null
}

/** A save as it was sent: its draft, and the item that draft was compared with. */
export type SentSave = { draft: ItemDraft; base: EventItem }

/**
 * The item was read again with the editor open: who came into its Fields of people meanwhile and
 * who left them, put into the draft too, what was typed kept. Without it, saving would undo what
 * someone else did, as a loose name linked on another device, for the people go whole. Whoever took
 * the place of a loose name (the person linked) takes it in the draft, or stays out if the draft
 * already took that name out. An Audience not touched here follows the one read, or a list chosen
 * elsewhere meanwhile could be opened to "Todos" by a save that never meant to. The base takes the
 * people and the Audience and nothing else: any other change made elsewhere (a name, a new Field)
 * stays unknown here, or it would look undone in the draft. What the save `sent` did write is
 * not taken for someone else's, and is counted only once.
 */
export function withItemReadAgain(
  { draft, base: opened, sent }: OpenDraft,
  now: EventItem,
): OpenDraft {
  const base = sent ? withWhatLanded(opened, now, sent) : opened
  const read = initialItemDraft(now).fields
  const before = initialItemDraft(base).fields
  const fields = draft.fields.map((field) => {
    const was = before.find((f) => f.key === field.key)
    const is = read.find((f) => f.key === field.key)
    if (field.type !== 'PEOPLE' || was?.type !== 'PEOPLE' || is?.type !== 'PEOPLE') return field
    return { ...field, people: mergePeople(field.people, was.people, is.people) }
  })
  const audience = audienceDraft(now.audience)
  const touched = !sameAudience(draft.audience, audienceDraft(base.audience))
  // The same as read: kept as it is, with the list "Todos" remembers.
  const keep = !audience || touched || sameAudience(draft.audience, audience)
  return {
    draft: { ...draft, fields, audience: keep ? draft.audience : audience },
    base: {
      ...base,
      audience: now.audience ?? base.audience,
      fields: base.fields.map((field) => {
        const is = now.fields.find((f) => f.id === field.id)
        return field.type === 'PEOPLE' && is?.type === 'PEOPLE'
          ? { ...field, people: is.people }
          : field
      }),
    },
    ...(sent && { sent: { ...sent, base: withWhatLanded(sent.base, now, sent) } }),
  }
}

/**
 * A save that failed halfway: what it sent, the new Fields it added (their ids, by key) and the one
 * whose write failed, which may have been added too, its answer lost.
 */
export type FailedSave = { sent: SentSave; added: ReadonlyMap<string, number>; failed?: string }

/**
 * The item read again after a save that failed halfway, for the next try to write only what is
 * still missing. What was changed here, by that save or since, is compared with the item as it is
 * now; what was not stays as it opened, in the draft and in the base, so that what another Owner
 * did meanwhile is neither undone nor taken for a change made here. Their new Fields stay out of
 * both, while those this save added get their ids. A Field deleted elsewhere is a new one again if
 * it was changed here.
 */
export function withItemAfterFailure(open: OpenDraft, now: EventItem, save: FailedSave): OpenDraft {
  const { base } = open
  const sent = open.sent ?? save.sent
  const was = initialItemDraft(base)
  const drafts = [open.draft, sent.draft]
  const touched = (part: (draft: ItemDraft) => unknown) => drafts.some((d) => part(d) !== part(was))

  const added = addedFields(base, now, save)
  const withIds = open.draft.fields.map((field) => {
    const id = added.get(field.key)
    return id === undefined ? field : { ...field, id, key: fieldKey(id) }
  })
  const read = withItemReadAgain({ draft: { ...open.draft, fields: withIds }, base, sent }, now)
  const place = {
    name: (touched((d) => d.placeName) ? now : base).place?.name ?? null,
    timezone: (touched((d) => d.placeTimezone) ? now : base).place?.timezone ?? null,
  }
  return {
    draft: { ...read.draft, fields: newWhenDeleted(read.draft, base, now, sent.draft) },
    base: {
      ...now,
      name: touched((d) => d.name) ? now.name : base.name,
      when: whenToCompare(open, now, touched),
      place: place.name || place.timezone ? place : null,
      highlight: touched((d) => d.highlight) ? now.highlight : base.highlight,
      audience: read.base.audience,
      fields: fieldsToCompare(open, read.base, now, sent.draft, new Set(added.values())),
    },
  }
}

/**
 * The base with the people and the Audience the save `sent` did write, so that they are not taken
 * for another Owner's: whoever it added or took out may have been put back as before since. Only
 * what that save changed counts: the rest, equal to the item now or not, is not its doing.
 */
function withWhatLanded(base: EventItem, now: EventItem, sent: SentSave): EventItem {
  const audience = audienceDraft(now.audience)
  const audienceLanded =
    !sameAudience(sent.draft.audience, audienceDraft(sent.base.audience)) &&
    sameAudience(sent.draft.audience, audience)
  const before = initialItemDraft(sent.base).fields
  return {
    ...base,
    audience: audienceLanded ? now.audience : base.audience,
    fields: base.fields.map((field) => {
      const is = now.fields.find((f) => f.id === field.id)
      const was = before.find((f) => f.id === field.id)
      const typed = sent.draft.fields.find((f) => f.id === field.id)
      if (
        field.type !== 'PEOPLE' ||
        is?.type !== 'PEOPLE' ||
        was?.type !== 'PEOPLE' ||
        typed?.type !== 'PEOPLE'
      ) {
        return field
      }
      const kept = field.people.flatMap((p) => {
        const inWas = was.people.find(samePerson(p))
        const inSent = typed.people.find(samePerson(p))
        const inNow = is.people.find(samePerson(p))
        if (inWas && !inSent && !inNow) return []
        const noteLanded =
          inSent &&
          inNow &&
          inSent.note !== inWas?.note &&
          inSent.note.trim() === (inNow.personalNote ?? '')
        return [noteLanded ? inNow : p]
      })
      const came = is.people.filter(
        (p) =>
          !field.people.some(samePerson(p)) &&
          !was.people.some(samePerson(p)) &&
          typed.people.some(samePerson(p)),
      )
      return { ...field, people: [...kept, ...came] }
    }),
  }
}

/** What was changed here of a Field the item has, by the failed save or since. */
function changedParts(field: ItemField, drafts: ItemDraft[]): string[] {
  return drafts.flatMap((draft) => {
    const typed = draft.fields.find((f) => f.id === field.id)
    return typed ? Object.keys(fieldChanges(fieldInput(typed), field)) : []
  })
}

/** The Fields in the editor, one changed here and deleted elsewhere as a new one. */
function newWhenDeleted(
  draft: ItemDraft,
  base: EventItem,
  now: EventItem,
  sent: ItemDraft,
): FieldDraft[] {
  const deleted = base.fields.filter(
    (field) => !hasField(now, field.id) && changedParts(field, [draft, sent]).length > 0,
  )
  return deleted.reduce(
    (current, { id }) => ({
      ...current,
      fields: current.fields.map((f) =>
        f.id === id ? { ...f, id: null, key: newFieldKey(current) } : f,
      ),
    }),
    draft,
  ).fields
}

/**
 * The Fields the next try is compared with: of each, the parts changed here as they are now and the
 * others as they opened; those the failed save added; and one deleted elsewhere only while it is
 * in the editor, not changed. In the order they have now if they were put in another here.
 */
function fieldsToCompare(
  { draft, base }: OpenDraft,
  /** The base with the people already as read. */
  read: EventItem,
  now: EventItem,
  sent: ItemDraft,
  added: ReadonlySet<number>,
): ItemField[] {
  const drafts = [draft, sent]
  const opened = read.fields.flatMap((field): ItemField[] => {
    const changed = changedParts(
      base.fields.find((f) => f.id === field.id)!,
      drafts,
    )
    const is = now.fields.find((f) => f.id === field.id)
    if (!is) {
      const inEditor = draft.fields.some((f) => f.id === field.id)
      return inEditor && changed.length === 0 ? [field] : []
    }
    const parts = Object.entries(is).filter(([part]) => changed.includes(part))
    return [{ ...field, ...Object.fromEntries(parts) } as ItemField]
  })
  const fields = [...opened, ...now.fields.filter((f) => added.has(f.id))]
  if (drafts.every((d) => fieldWrites(d, base).order === null)) return fields
  const position = ({ id }: ItemField) => {
    const at = now.fields.findIndex((f) => f.id === id)
    return at < 0 ? now.fields.length : at
  }
  return fields.sort((a, b) => position(a) - position(b))
}

/**
 * The day and the time the next try is compared with, each as it is now if changed here. A time
 * needs its day: both as they are now when one was typed here and the item has no day anymore, or
 * when the day was cleared here.
 */
function whenToCompare(
  { draft, base }: OpenDraft,
  now: EventItem,
  touched: (part: (draft: ItemDraft) => unknown) => boolean,
): EventItem['when'] {
  const dateTouched = touched((d) => d.date)
  const timeTouched = touched((d) => d.time)
  const typed = (dateTouched && !!draft.date.trim()) || (timeTouched && !!draft.time.trim())
  const both = (!now.when && typed) || (dateTouched && !draft.date.trim())
  const date = (both || dateTouched ? now : base).when?.date
  const time = (both || timeTouched ? now : base).when?.time ?? null
  const timezone = (now.when ?? base.when)?.timezone
  return date && timezone ? { date, time, timezone } : null
}

/**
 * The new Fields a failed save added that the item still has, their ids by key. The one whose
 * answer was lost is told by its content, among the Fields not known here.
 */
function addedFields(base: EventItem, now: EventItem, save: FailedSave): Map<string, number> {
  const added = new Map([...save.added].filter(([, id]) => hasField(now, id)))
  const sent = save.sent.draft.fields.find((f) => f.key === save.failed && f.id === null)
  if (!sent || save.added.has(sent.key)) return added
  const known = new Set([...base.fields.map((f) => f.id), ...added.values()])
  const input = fieldInput(sent)
  const lost = now.fields.findLast(
    (f) =>
      !known.has(f.id) && f.type === input.type && Object.keys(fieldChanges(input, f)).length === 0,
  )
  if (lost) added.set(sent.key, lost.id)
  return added
}

/**
 * The people typed, with who came in and who left between two reads of the Field, and who is out of
 * the Event as read now: whoever is back in it sees the item again. A Personal note not typed here
 * follows the one read. The note of a loose name linked to someone already in the Field went below
 * theirs (PROJ-204): that alone is not typing, and what was typed keeps it, or saving would lose it.
 */
function mergePeople(typed: PersonDraft[], was: PersonDraft[], is: PersonDraft[]): PersonDraft[] {
  const left = was.filter((p) => !is.some(samePerson(p)))
  const replaced = linkedPlaces(was, is)
  const gone = left.filter((p) => p.userId === null && p.note)
  const noteReadAgain = (p: PersonDraft, now: PersonDraft): string => {
    const before = was.find(samePerson(p))?.note ?? replaced.get(now)?.note
    if (before === undefined) return p.note
    const joined = gone.filter(
      (name) => hasNote(now.note, name.note) && !hasNote(before, name.note),
    )
    // Linked with the name still in this draft: on another device, or here and its answer was lost.
    const stillHere = typed.filter((t) => joined.some(samePerson(t)))
    const asBefore =
      p.note === before || gone.some((name) => p.note === joinPersonalNotes(before, name.note))
    const namesAsBefore = stillHere.every((t) => joined.find(samePerson(t))?.note === t.note)
    if (asBefore && namesAsBefore) return now.note
    return stillHere.reduce((note, t) => joinPersonalNotes(note.trim(), t.note.trim()), p.note)
  }
  let people = typed.map((p) => {
    const now = is.find(samePerson(p))
    if (!now) return p
    return { ...p, outOfEvent: now.outOfEvent, note: noteReadAgain(p, now) }
  })
  for (const person of is) {
    if (was.some(samePerson(person)) || people.some(samePerson(person))) continue
    const name = replaced.get(person)
    if (name) {
      const isTheName = samePerson(name)
      people = people.map((p) =>
        isTheName(p) ? { ...person, note: p.note === name.note ? person.note : p.note } : p,
      )
      continue
    }
    // Only a User has a key of their own: a loose name takes the next free one.
    const keys = people.map((p) => p.key)
    const key = person.userId === null ? nextKey('name', keys) : person.key
    people = [...people, { ...person, key }]
  }
  return people.filter((p) => !left.some(samePerson(p)))
}

/** Whether a Personal note already has the other, line by line. */
const hasNote = (note: string, other: string) => joinPersonalNotes(note, other) === note

/**
 * Each User who came in where a loose name was, with that name: linking keeps the place, so both
 * stand between the same people, whoever else came in or left.
 */
function linkedPlaces(was: PersonDraft[], is: PersonDraft[]): Map<PersonDraft, PersonDraft> {
  const places = new Map<PersonDraft, PersonDraft>()
  let from = 0
  let came: PersonDraft[] = []
  const pair = (to: number) => {
    const names = was.slice(from, to).filter((p) => p.userId === null && !is.some(samePerson(p)))
    names.slice(0, came.length).forEach((name, i) => places.set(came[i], name))
    came = []
  }
  for (const person of is) {
    const at = was.findIndex(samePerson(person))
    if (at < 0) {
      if (person.userId !== null) came.push(person)
      continue
    }
    pair(at)
    from = at + 1
  }
  pair(was.length)
  return places
}

/** Typing someone's Personal note ("dirigindo", the localizador). */
export function editPersonalNote(
  draft: ItemDraft,
  key: string,
  personKey: string,
  note: string,
): ItemDraft {
  return editPeopleField(draft, key, (field) => ({
    ...field,
    people: field.people.map((p) => (p.key === personKey ? { ...p, note } : p)),
  }))
}

/** "Quem vê as notas": each their own (`PRIVATE`) or everyone in the item (`ALL`). */
export function setNotesVisibility(
  draft: ItemDraft,
  key: string,
  visibility: PersonalNotesVisibility,
): ItemDraft {
  return editPeopleField(draft, key, (field) => ({ ...field, visibility }))
}

/** "No Resumo" of the item itself: its Highlight on or off, whatever its Fields do. */
export function toggleItemHighlight(draft: ItemDraft): ItemDraft {
  return { ...draft, highlight: !draft.highlight }
}

/**
 * The names of the Fields in Highlight, which already take the item to the Resumo ("Já aparece no
 * Resumo por causa de Obs"); an unnamed one counts as "Field sem nome".
 */
export function highlightedBy(draft: ItemDraft): string[] {
  return draft.fields.filter((f) => f.highlight).map((f) => f.name.trim() || 'Field sem nome')
}

/** "no Resumo": a Field's Highlight on or off. */
export function toggleHighlight(draft: ItemDraft, key: string): ItemDraft {
  return {
    ...draft,
    fields: draft.fields.map((f) => (f.key === key ? { ...f, highlight: !f.highlight } : f)),
  }
}

/** One place up (`-1`) or down (`1`); at either end it stays. */
export function moveField(draft: ItemDraft, key: string, by: -1 | 1): ItemDraft {
  const from = draft.fields.findIndex((f) => f.key === key)
  const to = from + by
  if (from < 0 || to < 0 || to >= draft.fields.length) return draft
  const fields = [...draft.fields]
  ;[fields[from], fields[to]] = [fields[to], fields[from]]
  return { ...draft, fields }
}

export function removeField(draft: ItemDraft, key: string): ItemDraft {
  const fields = draft.fields.filter((f) => f.key !== key)
  const isNew = draft.fields.some((f) => f.key === key && f.id === null)
  if (!isNew) return { ...draft, fields }
  return { ...draft, fields, removedKeys: [...(draft.removedKeys ?? []), key] }
}

/** A Team as an Audience takes it: who of it goes to the Event, at that moment (PROJ-199). */
export function teamParticipants(team: Team, participantIds: readonly number[]): number[] {
  return team.memberIds.filter((id) => participantIds.includes(id))
}

/** Whether everyone of the Team who goes is in the chosen list already (a Team with no one, never). */
export function teamCopied(
  audience: AudienceDraft,
  team: Team,
  participantIds: readonly number[],
): boolean {
  const people = teamParticipants(team, participantIds)
  return people.length > 0 && people.every((id) => audience.userIds.includes(id))
}

/** "Todos que vão" or "Escolher pessoas", the chosen list kept either way. */
export function setAudienceKind(
  audience: AudienceDraft,
  kind: AudienceDraft['kind'],
): AudienceDraft {
  return { ...audience, kind }
}

/**
 * "Copiar de um Team": adds who of it goes to the chosen list, each once, choosing the list from
 * "Todos". The Team is never kept, only its people.
 */
export function copyTeam(
  audience: AudienceDraft,
  team: Team,
  participantIds: readonly number[],
): AudienceDraft {
  return {
    kind: 'SELECTED',
    userIds: uniqueAscending([...audience.userIds, ...teamParticipants(team, participantIds)]),
  }
}

/**
 * A Team chip of "Quem vê" pressed: from "Todos", a list of just the Team's people who go; on a
 * list, the Team copied in. It never takes anyone out: the list keeps no Team, so whoever came
 * from it may also have been chosen avulso or by another Team (PROJ-272).
 */
export function copyTeamChip(
  audience: AudienceDraft,
  team: Team,
  participantIds: readonly number[],
): AudienceDraft {
  const from = audience.kind === 'ALL' ? { kind: 'SELECTED' as const, userIds: [] } : audience
  return copyTeam(from, team, participantIds)
}

/**
 * Who of a chosen list no longer goes to the Event (left it while the item was being edited):
 * the API refuses them, so "Quem vê" marks them to be taken out. Nobody for "Todos".
 */
export function audienceGone(audience: AudienceDraft, participantIds: readonly number[]): number[] {
  if (audience.kind === 'ALL') return []
  return audience.userIds.filter((id) => !participantIds.includes(id))
}

/** One Participant ("avulso") in or out of the chosen list. */
export function togglePerson(audience: AudienceDraft, userId: number): AudienceDraft {
  const userIds = audience.userIds.includes(userId)
    ? audience.userIds.filter((id) => id !== userId)
    : uniqueAscending([...audience.userIds, userId])
  return { kind: 'SELECTED', userIds }
}

/**
 * How many people the Audience reaches: everyone going for "Todos"; otherwise the chosen and,
 * each once, the Participants in a Field of people of the item (never a loose name, nor someone
 * out of the Event).
 */
export function audienceReach(
  audience: AudienceDraft,
  fields: readonly FieldDraft[],
  participantIds: readonly number[],
): number {
  if (audience.kind === 'ALL') return participantIds.length
  const inFields = fields.flatMap((f) =>
    f.type === 'PEOPLE'
      ? f.people.flatMap((p) => (p.userId !== null && !p.outOfEvent ? [p.userId] : []))
      : [],
  )
  const reached = new Set([...audience.userIds, ...inFields])
  return participantIds.filter((id) => reached.has(id)).length
}

/** The Audience as the API takes it. */
function audienceInput({ kind, userIds }: AudienceDraft): Audience {
  return kind === 'ALL' ? { kind } : { kind, userIds }
}

/** Whether two id lists, both ascending, hold the same ids. */
const sameIds = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((id, i) => id === b[i])

/** Whether two Audiences reach the same: both "Todos", the same list, or both not told. */
function sameAudience(a: AudienceDraft | null, b: AudienceDraft | null): boolean {
  if (!a || !b) return a === b
  if (a.kind !== b.kind) return false
  return a.kind === 'ALL' || sameIds(a.userIds, b.userIds)
}

/** The Field writes of a save, one route each (PROJ-198), made after the item's own. */
export type FieldWrites = {
  remove: number[]
  update: { id: number; changes: ItemFieldChanges }[]
  add: { key: string; input: ItemFieldInput }[]
  /** Saved Fields by id, a new one by its key (it gets its id only when added). */
  order: (number | string)[] | null
}

/**
 * What a save writes of the Fields: delete those gone, edit what changed of the others, add the
 * new ones at the end in the editor's order, and then, only when that would not already leave
 * them in the editor's order, order them all. The API orders only all the Fields it has: with the
 * item as read `now`, those another Owner added go last and those they deleted are left out.
 * Assumes a draft `itemDraftInput` accepted.
 */
export function fieldWrites(draft: ItemDraft, item?: EventItem, now?: EventItem): FieldWrites {
  const before = item?.fields ?? []
  const kept = new Set(draft.fields.flatMap((f) => (f.id === null ? [] : [f.id])))
  const update: FieldWrites['update'] = []
  const add: FieldWrites['add'] = []
  for (const field of draft.fields) {
    const input = fieldInput(field)
    const was = field.id === null ? undefined : before.find((f) => f.id === field.id)
    if (!was) {
      add.push({ key: field.key, input })
      continue
    }
    const changes = fieldChanges(input, was)
    if (Object.keys(changes).length > 0) update.push({ id: was.id, changes })
  }
  const stillThere = (id: number) => !now || hasField(now, id)
  const remove = before.filter((f) => !kept.has(f.id) && stillThere(f.id)).map((f) => f.id)
  const saved = [
    ...before.filter((f) => kept.has(f.id) && stillThere(f.id)).map((f) => fieldKey(f.id)),
    ...add.map((a) => a.key),
  ]
  const wanted = draft.fields.filter((f) => f.id === null || stillThere(f.id))
  const inOrder = saved.every((key, i) => key === wanted[i].key)
  const others = item && now ? fieldsNotIn(item, now).map((f) => f.id) : []
  const order = inOrder ? null : [...wanted.map((f) => f.id ?? f.key), ...others]
  return { remove, update, add, order }
}

/** The Fields of the item `now` that `item` does not know: another Owner added them meanwhile. */
export function fieldsNotIn(item: EventItem, now: EventItem): ItemField[] {
  return now.fields.filter((field) => !hasField(item, field.id))
}

const hasField = (item: EventItem, id: number) => item.fields.some((f) => f.id === id)

/** A Field as the API takes it, trimmed. */
function fieldInput(field: FieldDraft): ItemFieldInput {
  const name = field.name.trim()
  const { highlight } = field
  if (field.type !== 'PEOPLE')
    return { type: field.type, name, value: field.value.trim(), highlight }
  return {
    type: 'PEOPLE',
    name,
    highlight,
    personalNotesVisibility: field.visibility,
    people: field.people.map((p) => personInput(p.userId, p.name, p.note)),
  }
}

/** One person as the API takes them: by `userId`, or by name if loose; a blank note is none. */
function personInput(userId: number | null, name: string, note: string | null): FieldPersonInput {
  const personalNote = note?.trim() || null
  return userId === null ? { name, personalNote } : { userId, personalNote }
}

/** What changed of a saved Field: each part on its own, the people whole. */
function fieldChanges(input: ItemFieldInput, was: ItemField): ItemFieldChanges {
  const common = {
    ...(input.name !== was.name && { name: input.name }),
    ...(input.highlight !== was.highlight && { highlight: input.highlight }),
  }
  if (input.type !== 'PEOPLE') {
    const value = was.type === input.type ? was.value : undefined
    return { ...common, ...(input.value !== value && { value: input.value }) }
  }
  if (was.type !== 'PEOPLE') return common
  const before = was.people.map((p) => personInput(p.userId, p.name, p.personalNote))
  const samePeople = JSON.stringify(input.people) === JSON.stringify(before)
  return {
    ...common,
    ...(input.personalNotesVisibility !== was.personalNotesVisibility && {
      personalNotesVisibility: input.personalNotesVisibility,
    }),
    ...(!samePeople && { people: input.people }),
  }
}

export function hasFieldWrites({ remove, update, add, order }: FieldWrites): boolean {
  return remove.length + update.length + add.length > 0 || order !== null
}

/** A write of one Field (added or edited) that failed, with the key of the Field it was. */
export class FieldWriteError extends Error {
  constructor(
    readonly key: string,
    readonly cause: unknown,
  ) {
    super(cause instanceof Error ? cause.message : String(cause))
    this.name = 'FieldWriteError'
  }
}

/**
 * The chosen list of a new item was not saved: the item, created or (`maybe`) lost with the
 * connection, may be for "Todos".
 */
export class NewItemAudienceError extends Error {
  readonly created: 'yes' | 'maybe'
  constructor(
    readonly cause: unknown,
    { created }: { created: 'yes' | 'maybe' },
  ) {
    super(cause instanceof Error ? cause.message : String(cause))
    this.name = 'NewItemAudienceError'
    this.created = created
  }
}

/**
 * Whether the item's place has a zone of its own that differs from the Event's: "Onde" then shows
 * the zone open; otherwise it stays hidden behind "Fuso do Event · … · trocar".
 */
export function placeZoneDiffers(draft: ItemDraft, eventTimezone: string): boolean {
  return draft.placeTimezone !== null && draft.placeTimezone !== eventTimezone
}

/** Whose clock the time is on: the place's own zone, or else the Event's ("Hora · Manaus"). */
export function draftTimezone(draft: ItemDraft, eventTimezone: string): string {
  return draft.placeTimezone ?? eventTimezone
}

/**
 * Checks the draft before sending (the API checks it again, PROJ-187): a time only with a date.
 * Creating, answers the whole payload; editing (`item` given), only what changed, the place whole
 * if any part did, or `null` when nothing did. With the item as read `now`, the part of the place
 * not changed here goes as it is there.
 */
export function itemDraftInput(draft: ItemDraft): {
  errors: ItemDraftErrors
  input: NewItemInput | null
}
export function itemDraftInput(
  draft: ItemDraft,
  item: EventItem,
  now?: EventItem,
): { errors: ItemDraftErrors; input: EventItemChanges | null }
export function itemDraftInput(
  draft: ItemDraft,
  item?: EventItem,
  now?: EventItem,
): { errors: ItemDraftErrors; input: NewItemInput | EventItemChanges | null } {
  const errors: ItemDraftErrors = {}
  const name = draft.name.trim()
  if (!name) errors.name = MESSAGES.nameMissing
  else if (name.length > NAME_MAX) errors.name = MESSAGES.nameLong

  const date = dateFromTyping(draft.date)
  if (draft.date.trim() && !date) errors.date = MESSAGES.notADate
  const time = timeFromTyping(draft.time)
  if (draft.time.trim() && !time) errors.time = MESSAGES.notATime
  else if (time && !draft.date.trim()) errors.time = MESSAGES.timeWithoutDate

  const placeName = draft.placeName.trim() || null
  if (placeName && placeName.length > PLACE_NAME_MAX) errors.placeName = MESSAGES.placeNameLong
  for (const field of draft.fields) {
    const message = fieldError(field)
    if (message) errors[fieldErrorKey(field.key)] = message
  }
  if (draft.audience?.kind === 'SELECTED' && draft.audience.userIds.length === 0) {
    errors.audience = MESSAGES.audienceNobody
  }

  if (Object.keys(errors).length > 0) return { errors, input: null }
  const place: ItemPlaceInput | null =
    placeName || draft.placeTimezone ? { name: placeName, timezone: draft.placeTimezone } : null
  const audienceWas = initialItemDraft(item).audience
  const audience =
    !draft.audience || sameAudience(draft.audience, audienceWas)
      ? {}
      : { audience: audienceInput(draft.audience) }
  // The item's own Highlight goes only when it changes: on, for a new item, never "off".
  const highlight =
    draft.highlight === (item?.highlight ?? false) ? {} : { highlight: draft.highlight }
  if (!item) return { errors, input: { name, date, time, place, ...highlight, ...audience } }

  const before = item.place
  const nameChanged = placeName !== (before?.name ?? null)
  const zoneChanged = draft.placeTimezone !== (before?.timezone ?? null)
  const known = now ? now.place : before
  const newName = nameChanged ? placeName : (known?.name ?? null)
  const newZone = zoneChanged ? draft.placeTimezone : (known?.timezone ?? null)
  const newPlace = newName || newZone ? { name: newName, timezone: newZone } : null
  const changes: EventItemChanges = {
    ...(name !== item.name && { name }),
    ...(date !== (item.when?.date ?? null) && { date }),
    ...(time !== (item.when?.time ?? null) && { time }),
    ...((nameChanged || zoneChanged) && { place: newPlace }),
    ...highlight,
    ...audience,
  }
  return { errors, input: Object.keys(changes).length > 0 ? changes : null }
}

/** What is wrong with one Field, or `null`. */
function fieldError(field: FieldDraft): string | null {
  const name = field.name.trim()
  if (!name) return MESSAGES.fieldNameMissing
  if (name.length > FIELD_NAME_MAX) return MESSAGES.fieldNameLong
  if (field.type !== 'PEOPLE') {
    const { max, message } = VALUE_LIMITS[field.type]
    return field.value.trim().length > max ? message : null
  }
  if (field.people.some((p) => p.userId === null && p.name.trim().length > LOOSE_NAME_MAX)) {
    return MESSAGES.looseNameLong
  }
  if (field.people.some((p) => p.note.trim().length > PERSONAL_NOTE_MAX)) {
    return MESSAGES.personalNoteLong
  }
  return null
}

const FIELD_BY_PATH: Record<string, [Exclude<keyof ItemDraft, 'fields' | 'removedKeys'>, string]> =
  {
    name: ['name', 'Confira o nome do item.'],
    date: ['date', 'Confira o dia.'],
    time: ['time', 'Confira a hora.'],
    place: ['placeName', 'Informe o nome ou o fuso do lugar.'],
    'place.name': ['placeName', 'Confira o nome do lugar.'],
    'place.timezone': ['placeTimezone', 'Escolha o fuso de novo.'],
    audience: ['audience', 'Confira quem vê.'],
    'audience.userIds': ['audience', 'Confira quem vê.'],
  }

/**
 * A refused save on the inputs it is about: `EVENT_ITEM_TIME_WITHOUT_DATE` on the time,
 * `VALIDATION_ERROR` on the inputs its details name, or on the Field whose write it refused.
 * Anything else is the save's.
 */
export function errorsFromApi(error: unknown): ItemDraftErrors {
  if (error instanceof FieldWriteError) {
    const { cause, key } = error
    if (cause instanceof ApiError && cause.code === 'VALIDATION_ERROR') {
      return { [fieldErrorKey(key)]: MESSAGES.fieldRefused }
    }
    if (cause instanceof ApiError && cause.code === 'NOT_A_PARTICIPANT') {
      return { [fieldErrorKey(key)]: MESSAGES.notAParticipant }
    }
    return errorsFromApi(cause)
  }
  if (error instanceof NewItemAudienceError) {
    const { cause, created } = error
    const notGoing = cause instanceof ApiError && cause.code === 'NOT_A_PARTICIPANT'
    const audience = notGoing
      ? MESSAGES.createdNotAParticipant
      : created === 'maybe'
        ? MESSAGES.maybeCreatedForEveryone
        : MESSAGES.createdForEveryone
    // Why it failed too, on its own input or as the save's.
    return { ...errorsFromApi(cause), audience }
  }
  if (!(error instanceof ApiError)) return { form: MESSAGES.saveFailed }
  if (error.code === 'EVENT_ITEM_TIME_WITHOUT_DATE') return { time: MESSAGES.timeWithoutDate }
  if (error.code === 'NOT_A_PARTICIPANT') return { audience: MESSAGES.audienceNotAParticipant }
  if (error.code !== 'VALIDATION_ERROR') return { form: error.message }
  const details = Array.isArray(error.details) ? (error.details as { path?: unknown }[]) : []
  const errors: ItemDraftErrors = {}
  for (const { path } of details) {
    const field = typeof path === 'string' ? FIELD_BY_PATH[path] : undefined
    if (field) errors[field[0]] = field[1]
  }
  return Object.keys(errors).length > 0 ? errors : { form: error.message }
}
