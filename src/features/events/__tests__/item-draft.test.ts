import { ApiError, validationError } from '@/shared/lib/api-error'

import {
  addAddressField,
  addLooseName,
  addParticipant,
  addPeopleField,
  addTextField,
  editPersonalNote,
  draftTimezone,
  editField,
  errorsFromApi,
  FieldWriteError,
  fieldWrites,
  hasFieldWrites,
  highlightedBy,
  initialItemDraft,
  itemDraftInput,
  linkLooseName,
  moveField,
  placeZoneDiffers,
  removeField,
  removePerson,
  setNotesVisibility,
  setAudienceKind,
  teamCopied,
  teamParticipants,
  toggleHighlight,
  toggleItemHighlight,
  togglePerson,
  copyTeam,
  audienceGone,
  copyTeamChip,
  audienceReach,
  withItemAfterFailure,
  withItemReadAgain,
  type AudienceDraft,
  type ItemDraft,
  type OpenDraft,
  type PeopleFieldDraft,
} from '../item-draft'
import type { EventItem, ItemField } from '../schemas'
import type { Team } from '@/shared/domain/team'

const MANAUS_TZ = 'America/Manaus'

/** Passagem de som, Saturday at the Teatro Amazonas, in Manaus' time (the Event's). */
const passagem: EventItem = {
  id: 6,
  name: 'Passagem de som',
  when: { date: '2026-11-21', time: '15:00', timezone: MANAUS_TZ },
  place: { name: 'Teatro Amazonas', timezone: null },
  state: 'PUBLISHED',
  highlight: false,
  audience: { kind: 'ALL' },
  updatedAt: null,
  updatedBy: null,
  marks: [],
  fields: [
    { id: 1, type: 'TEXT', name: 'Obs', value: 'Despachar o som às 14h', highlight: false },
    { id: 2, type: 'TEXT', name: 'Contato', value: '(92) 98888-0000', highlight: true },
  ],
}

const empty = initialItemDraft()
const filled: ItemDraft = {
  ...empty,
  name: ' Translado de volta ',
  date: '22/11/2026',
  time: '0:40',
}

describe('initialItemDraft', () => {
  it('opens empty for a new item, in the Event’s timezone', () => {
    expect(empty).toEqual({
      name: '',
      date: '',
      time: '',
      placeName: '',
      highlight: false,
      placeTimezone: null,
      fields: [],
      audience: { kind: 'ALL', userIds: [] },
    })
  })

  it('opens with the item as it is, the date as typed', () => {
    expect(initialItemDraft(passagem)).toEqual({
      name: 'Passagem de som',
      date: '21/11/2026',
      time: '15:00',
      placeName: 'Teatro Amazonas',
      placeTimezone: null,
      highlight: false,
      fields: [
        {
          type: 'TEXT',
          key: 'field-1',
          id: 1,
          name: 'Obs',
          value: 'Despachar o som às 14h',
          highlight: false,
        },
        {
          type: 'TEXT',
          key: 'field-2',
          id: 2,
          name: 'Contato',
          value: '(92) 98888-0000',
          highlight: true,
        },
      ],
      audience: { kind: 'ALL', userIds: [] },
    })
  })
})

describe('itemDraftInput, creating', () => {
  it('sends name, date and local time, trimmed, with no place', () => {
    expect(itemDraftInput(filled)).toEqual({
      errors: {},
      input: { name: 'Translado de volta', date: '2026-11-22', time: '00:40', place: null },
    })
  })

  it('sends an item with no date (the General info)', () => {
    expect(itemDraftInput({ ...empty, name: 'O que levar' }).input).toEqual({
      name: 'O que levar',
      date: null,
      time: null,
      place: null,
    })
  })

  it('sends a date with no time ("a definir")', () => {
    expect(itemDraftInput({ ...filled, time: '' }).input).toMatchObject({
      date: '2026-11-22',
      time: null,
    })
  })

  it("sends the place, its own timezone or none for the Event's", () => {
    const toVitoria = { ...filled, placeName: ' Vitória ', placeTimezone: 'America/Sao_Paulo' }

    expect(itemDraftInput(toVitoria).input?.place).toEqual({
      name: 'Vitória',
      timezone: 'America/Sao_Paulo',
    })
    expect(itemDraftInput({ ...filled, placeName: 'Hotel Taj Mahal' }).input?.place).toEqual({
      name: 'Hotel Taj Mahal',
      timezone: null,
    })
  })

  it('refuses a time with no date, sending nothing', () => {
    expect(itemDraftInput({ ...filled, date: '' })).toEqual({
      errors: { time: 'Para pôr a hora, informe o dia.' },
      input: null,
    })
  })

  it.each([
    ['a missing name', { name: '  ' }, 'name', 'Informe o nome do item.'],
    ['a long name', { name: 'x'.repeat(201) }, 'name', 'Use um nome de até 200 caracteres.'],
    ['a date that is not one', { date: '31/02/2026' }, 'date', 'Use uma data como 21/11/2026.'],
    ['a time that is not one', { time: '24:00' }, 'time', 'Use uma hora como 16:00.'],
    ['a long place name', { placeName: 'x'.repeat(201) }, 'placeName', 'Use até 200 caracteres.'],
  ])('refuses %s on its field', (_, change, field, message) => {
    expect(itemDraftInput({ ...filled, ...change })).toEqual({
      errors: { [field]: message },
      input: null,
    })
  })
})

describe('itemDraftInput, editing', () => {
  it('sends only the time when only the time changed (15:00 → 16:00)', () => {
    const draft = { ...initialItemDraft(passagem), time: '16:00' }

    expect(itemDraftInput(draft, passagem)).toEqual({ errors: {}, input: { time: '16:00' } })
  })

  it('sends nothing when nothing changed', () => {
    expect(itemDraftInput(initialItemDraft(passagem), passagem)).toEqual({
      errors: {},
      input: null,
    })
  })

  it('clears the date and the time with null, moving the item to the General info', () => {
    const draft = { ...initialItemDraft(passagem), date: '', time: '' }

    expect(itemDraftInput(draft, passagem).input).toEqual({ date: null, time: null })
  })

  it('sends the place whole when a part of it changed, and null when it is emptied', () => {
    const inVitoria = { ...initialItemDraft(passagem), placeTimezone: 'America/Sao_Paulo' }
    const nowhere = { ...initialItemDraft(passagem), placeName: '' }

    expect(itemDraftInput(inVitoria, passagem).input).toEqual({
      place: { name: 'Teatro Amazonas', timezone: 'America/Sao_Paulo' },
    })
    expect(itemDraftInput(nowhere, passagem).input).toEqual({ place: null })
  })
})

describe("the item's own Highlight (ADR-0021)", () => {
  it('opens off for a new item and as the item has it', () => {
    expect(empty.highlight).toBe(false)
    expect(initialItemDraft({ ...passagem, highlight: true }).highlight).toBe(true)
  })

  it('toggles on and off, whatever the Fields do', () => {
    const on = toggleItemHighlight(initialItemDraft(passagem))

    expect(on.highlight).toBe(true)
    expect(on.fields.map((f) => f.highlight)).toEqual([false, true])
    expect(toggleItemHighlight(on).highlight).toBe(false)
  })

  it('goes with a new item only when on, and with an edit only when it changed', () => {
    expect(itemDraftInput(filled).input).not.toHaveProperty('highlight')
    expect(itemDraftInput({ ...filled, highlight: true }).input).toMatchObject({ highlight: true })

    const draft = toggleItemHighlight(initialItemDraft(passagem))
    expect(itemDraftInput(draft, passagem).input).toEqual({ highlight: true })
    const marked = { ...passagem, highlight: true }
    expect(itemDraftInput(toggleItemHighlight(initialItemDraft(marked)), marked).input).toEqual({
      highlight: false,
    })
    expect(itemDraftInput(initialItemDraft(marked), marked).input).toBeNull()
  })

  it('names the Fields in Highlight that already take the item to the Resumo', () => {
    expect(highlightedBy(initialItemDraft(passagem))).toEqual(['Contato'])
    expect(highlightedBy(empty)).toEqual([])
    const unnamed = editField(initialItemDraft(passagem), 'field-2', { name: ' ' })
    expect(highlightedBy(unnamed)).toEqual(['Field sem nome'])
  })
})

describe('the Field of address (ADR-0021)', () => {
  it('is added at the end already named "Endereço", out of the Resumo', () => {
    const draft = addAddressField(initialItemDraft(passagem))

    expect(draft.fields[2]).toEqual({
      type: 'ADDRESS',
      key: 'new-1',
      id: null,
      name: 'Endereço',
      value: '',
      highlight: false,
    })
  })

  it('is written as an address Field, trimmed, and edited like a text one', () => {
    let draft = addAddressField(empty)
    draft = editField(draft, 'new-1', { value: ' Largo de São Sebastião, s/n ' })

    expect(fieldWrites({ ...draft, name: 'Show' }).add).toEqual([
      {
        key: 'new-1',
        input: {
          type: 'ADDRESS',
          name: 'Endereço',
          value: 'Largo de São Sebastião, s/n',
          highlight: false,
        },
      },
    ])
  })

  it('opens as the item has it and writes only what changed', () => {
    const withAddress: EventItem = {
      ...passagem,
      fields: [
        { id: 9, type: 'ADDRESS', name: 'Endereço', value: 'Rua A, 1', highlight: false },
        ...passagem.fields,
      ],
    }
    const draft = editField(initialItemDraft(withAddress), 'field-9', { value: 'Rua B, 2' })

    expect(draft.fields[0]).toMatchObject({ type: 'ADDRESS', id: 9, value: 'Rua B, 2' })
    expect(fieldWrites(draft, withAddress).update).toEqual([
      { id: 9, changes: { value: 'Rua B, 2' } },
    ])
  })

  it('refuses an address over 500 characters on its Field', () => {
    const draft = editField(addAddressField(filled), 'new-1', { value: 'x'.repeat(501) })

    expect(itemDraftInput(draft).errors).toEqual({
      'field:new-1': 'Use um endereço de até 500 caracteres.',
    })
  })
})

describe('placeZoneDiffers', () => {
  it("is open only for a zone of its own that differs from the Event's", () => {
    expect(placeZoneDiffers(empty, MANAUS_TZ)).toBe(false)
    expect(placeZoneDiffers({ ...empty, placeTimezone: MANAUS_TZ }, MANAUS_TZ)).toBe(false)
    expect(placeZoneDiffers({ ...empty, placeTimezone: 'America/Sao_Paulo' }, MANAUS_TZ)).toBe(true)
  })
})

describe('draftTimezone', () => {
  it("is the place's own timezone, or else the Event's", () => {
    expect(draftTimezone(empty, MANAUS_TZ)).toBe(MANAUS_TZ)
    expect(draftTimezone({ ...empty, placeTimezone: 'America/Sao_Paulo' }, MANAUS_TZ)).toBe(
      'America/Sao_Paulo',
    )
  })
})

describe('errorsFromApi', () => {
  it('puts a time with no date on the time', () => {
    const error = new ApiError(
      'EVENT_ITEM_TIME_WITHOUT_DATE',
      'O Event item só pode ter hora se tiver data.',
    )

    expect(errorsFromApi(error)).toEqual({ time: 'Para pôr a hora, informe o dia.' })
  })

  it('puts a VALIDATION_ERROR on the fields its details name', () => {
    const error = validationError([
      { path: 'name', message: 'x' },
      { path: 'place.timezone', message: 'x' },
      { path: 'place', message: 'x' },
    ])

    expect(errorsFromApi(error)).toEqual({
      name: 'Confira o nome do item.',
      placeTimezone: 'Escolha o fuso de novo.',
      placeName: 'Informe o nome ou o fuso do lugar.',
    })
  })

  it('puts a refused Field write on that Field, never on the item’s name', () => {
    const refused = validationError([{ path: 'name', message: 'x' }])
    const forbidden = new ApiError('FORBIDDEN', 'Você não tem permissão para esta ação.')

    expect(errorsFromApi(new FieldWriteError('new-1', refused))).toEqual({
      'field:new-1': 'Confira o nome e o valor do Field.',
    })
    expect(errorsFromApi(new FieldWriteError('field-2', forbidden))).toEqual({
      form: 'Você não tem permissão para esta ação.',
    })
  })

  it("shows any other refusal with the API's message, and a failure with its own", () => {
    expect(
      errorsFromApi(new ApiError('FORBIDDEN', 'Você não tem permissão para esta ação.')),
    ).toEqual({ form: 'Você não tem permissão para esta ação.' })
    expect(errorsFromApi(new Error('boom'))).toEqual({
      form: 'Não foi possível salvar. Tente de novo.',
    })
  })
})

/** The keys of the draft's Fields, in the editor's order. */
const keys = (draft: ItemDraft) => draft.fields.map((f) => f.key)

describe('the Field actions', () => {
  const opened = initialItemDraft(passagem)

  it('adds an empty text Field at the end, out of the Resumo', () => {
    const added = addTextField(addTextField(opened))

    expect(added.fields.slice(2)).toEqual([
      { type: 'TEXT', key: 'new-1', id: null, name: '', value: '', highlight: false },
      { type: 'TEXT', key: 'new-2', id: null, name: '', value: '', highlight: false },
    ])
  })

  it('edits the name and the value of one Field', () => {
    const edited = editField(opened, 'field-1', { value: 'Às 13h' })

    expect(edited.fields[0]).toMatchObject({ name: 'Obs', value: 'Às 13h' })
    expect(edited.fields[1]).toBe(opened.fields[1])
  })

  it('turns the Highlight on and off', () => {
    const on = toggleHighlight(opened, 'field-1')

    expect(on.fields[0].highlight).toBe(true)
    expect(toggleHighlight(on, 'field-1').fields[0].highlight).toBe(false)
  })

  it('moves a Field up and down, staying put at either end', () => {
    expect(keys(moveField(opened, 'field-2', -1))).toEqual(['field-2', 'field-1'])
    expect(keys(moveField(opened, 'field-1', 1))).toEqual(['field-2', 'field-1'])
    expect(keys(moveField(opened, 'field-1', -1))).toEqual(['field-1', 'field-2'])
    expect(keys(moveField(opened, 'field-2', 1))).toEqual(['field-1', 'field-2'])
  })

  it('deletes a Field', () => {
    expect(keys(removeField(opened, 'field-1'))).toEqual(['field-2'])
  })
})

describe('itemDraftInput, the Fields', () => {
  it('refuses a Field with no name, or a long name or value, on that Field', () => {
    const draft = addTextField({ ...filled, fields: [] })
    const named = (name: string, value = '') => editField(draft, 'new-1', { name, value })

    expect(itemDraftInput(named('  ', 'In-ear'))).toEqual({
      errors: { 'field:new-1': 'Dê um nome ao Field.' },
      input: null,
    })
    expect(itemDraftInput(named('x'.repeat(101))).errors).toEqual({
      'field:new-1': 'Use um nome de até 100 caracteres.',
    })
    expect(itemDraftInput(named('Obs', 'x'.repeat(2001))).errors).toEqual({
      'field:new-1': 'Use um valor de até 2000 caracteres.',
    })
  })
})

describe('fieldWrites', () => {
  const opened = initialItemDraft(passagem)

  it('creating, adds every Field in the editor’s order, trimmed, with its Highlight', () => {
    let draft = addTextField(addTextField(filled))
    draft = editField(draft, 'new-1', { name: ' Voltagem ', value: ' 127 V ' })
    draft = toggleHighlight(editField(draft, 'new-2', { name: 'O que levar', value: '' }), 'new-2')
    draft = moveField(draft, 'new-2', -1)

    expect(fieldWrites(draft)).toEqual({
      remove: [],
      update: [],
      add: [
        { key: 'new-2', input: { type: 'TEXT', name: 'O que levar', value: '', highlight: true } },
        {
          key: 'new-1',
          input: { type: 'TEXT', name: 'Voltagem', value: '127 V', highlight: false },
        },
      ],
      order: null,
    })
  })

  it('editing, writes nothing when no Field changed', () => {
    expect(fieldWrites(opened, passagem)).toEqual({ remove: [], update: [], add: [], order: null })
  })

  it('sends only what changed of a Field, the Highlight on its own', () => {
    const draft = toggleHighlight(editField(opened, 'field-1', { value: 'Às 13h' }), 'field-2')

    expect(fieldWrites(draft, passagem).update).toEqual([
      { id: 1, changes: { value: 'Às 13h' } },
      { id: 2, changes: { highlight: false } },
    ])
  })

  it('never gives a new Field the key of another taken out', () => {
    const draft = addPeopleField(removeField(addTextField(opened), 'new-1'))

    expect(draft.fields.at(-1)?.key).toBe('new-2')
  })

  it('deletes the Fields gone from the editor', () => {
    expect(fieldWrites(removeField(opened, 'field-1'), passagem)).toEqual({
      remove: [1],
      update: [],
      add: [],
      order: null,
    })
  })

  it('orders the Fields as the editor has them, by id and a new one by key, when adding at the end would not', () => {
    const swapped = moveField(opened, 'field-2', -1)
    const newFirst = moveField(moveField(addTextField(opened), 'new-1', -1), 'new-1', -1)
    const newLast = addTextField(opened)
    const named = (draft: ItemDraft) => editField(draft, 'new-1', { name: 'Obs 2' })

    expect(fieldWrites(swapped, passagem).order).toEqual([2, 1])
    expect(fieldWrites(named(newFirst), passagem).order).toEqual(['new-1', 1, 2])
    expect(fieldWrites(named(newLast), passagem).order).toBeNull()
  })
})

describe('withItemAfterFailure', () => {
  const opened = initialItemDraft(passagem)
  const added = new Map<string, number>()
  /** What the next try writes of the item itself. */
  const input = (draft: ItemDraft, sent: ItemDraft, now: EventItem) => {
    const next = withItemAfterFailure({ draft, base: passagem }, now, {
      sent: { draft: sent, base: passagem },
      added,
    })
    return itemDraftInput(next.draft, next.base).input
  }

  it('does not bring back a day another Owner took out', () => {
    expect(input(opened, opened, { ...passagem, when: null })).toBeNull()
  })

  it('sends the day with a time typed here when another Owner took the day out', () => {
    const typed = { ...opened, time: '16:00' }

    expect(input(typed, typed, { ...passagem, when: null })).toEqual({
      date: '2026-11-21',
      time: '16:00',
    })
  })

  it('sends only the time typed here when another Owner changed the day', () => {
    const typed = { ...opened, time: '16:00' }
    const moved = { ...passagem, when: { ...passagem.when!, date: '2026-11-22' } }

    expect(input(typed, typed, moved)).toEqual({ time: '16:00' })
  })

  it('does not bring back the day another Owner took out when only the time is cleared here', () => {
    const cleared = { ...opened, time: '' }

    expect(input(cleared, cleared, { ...passagem, when: null })).toBeNull()
  })

  it('clears the time another Owner added to the day cleared here', () => {
    const untimed = { ...passagem, when: { ...passagem.when!, time: null } }
    const cleared = { ...initialItemDraft(untimed), date: '' }
    const next = withItemAfterFailure({ draft: cleared, base: untimed }, passagem, {
      sent: { draft: cleared, base: untimed },
      added,
    })

    expect(itemDraftInput(next.draft, next.base).input).toEqual({ date: null, time: null })
  })

  it('sends the place whole with the part another Owner changed', () => {
    const typed = { ...opened, placeName: 'Arena' }
    const now = { ...passagem, place: { name: 'Teatro Amazonas', timezone: 'America/Belem' } }
    const next = withItemAfterFailure({ draft: typed, base: passagem }, now, {
      sent: { draft: typed, base: passagem },
      added,
    })

    expect(itemDraftInput(next.draft, next.base, now).input).toEqual({
      place: { name: 'Arena', timezone: 'America/Belem' },
    })
  })

  it('goes back to "Todos" over the list the failed save wrote', () => {
    const chosen = { kind: 'SELECTED' as const, userIds: [5] }

    expect(
      input(opened, { ...opened, audience: chosen }, { ...passagem, audience: chosen }),
    ).toEqual({ audience: { kind: 'ALL' } })
  })

  it('keeps who was taken out or put back after the failed save wrote the people', () => {
    const before = initialItemDraft(translado)
    const swapped = addLooseName(removePerson(before, 'field-3', 'user-3'), 'field-3', 'Ana')
    const carro = translado.fields[0] as Extract<ItemField, { type: 'PEOPLE' }>
    const ana = { userId: null, name: 'Ana', personalNote: null, outOfEvent: false }
    const now = {
      ...translado,
      fields: [{ ...carro, people: [...carro.people.slice(1), ana] }],
    }

    const next = withItemAfterFailure({ draft: before, base: translado }, now, {
      sent: { draft: swapped, base: translado },
      added,
    })
    expect(people(next.draft, 'field-3').map((p) => p.name)).toEqual([
      'Matias Costa',
      'Jacque Moreira',
      'Seu Raimundo',
    ])
    expect(fieldWrites(next.draft, next.base, now).update).toHaveLength(1)
  })

  it('undoes what the failed save wrote when it was typed back', () => {
    expect(input(opened, { ...opened, name: 'Som' }, { ...passagem, name: 'Som' })).toEqual({
      name: 'Passagem de som',
    })
  })
})

/**
 * Translado de volta, Sunday 00:40, with Carro 1 - EC: Matias driving, Jacque (out of the Event
 * since she was taken out) and Seu Raimundo, the local driver, as a loose name.
 */
const translado: EventItem = {
  id: 8,
  name: 'Translado de volta',
  when: { date: '2026-11-22', time: '00:40', timezone: MANAUS_TZ },
  place: null,
  state: 'PUBLISHED',
  highlight: false,
  audience: { kind: 'ALL' },
  updatedAt: null,
  updatedBy: null,
  marks: [],
  fields: [
    {
      id: 3,
      type: 'PEOPLE',
      name: 'Carro 1 - EC',
      highlight: true,
      personalNotesVisibility: 'PRIVATE',
      people: [
        { userId: 3, name: 'Matias Costa', personalNote: 'dirigindo', outOfEvent: false },
        { userId: 4, name: 'Jacque Moreira', personalNote: null, outOfEvent: true },
        { userId: null, name: 'Seu Raimundo', personalNote: null, outOfEvent: false },
      ],
    },
  ],
}

const LU = { userId: 5, name: 'Lu Andrade' }
const MATIAS = { userId: 3, name: 'Matias Costa' }

/** The Field of people at that key. */
const people = (draft: ItemDraft, key: string) =>
  draft.fields.find((f): f is PeopleFieldDraft => f.key === key && f.type === 'PEOPLE')!.people

describe('the Field of people actions', () => {
  const opened = initialItemDraft(translado)

  it('opens with its people in order, each with the note, the loose name and who is out of the Event', () => {
    expect(opened.fields).toEqual([
      {
        type: 'PEOPLE',
        key: 'field-3',
        id: 3,
        name: 'Carro 1 - EC',
        highlight: true,
        visibility: 'PRIVATE',
        people: [
          { key: 'user-3', userId: 3, name: 'Matias Costa', note: 'dirigindo', outOfEvent: false },
          { key: 'user-4', userId: 4, name: 'Jacque Moreira', note: '', outOfEvent: true },
          { key: 'name-1', userId: null, name: 'Seu Raimundo', note: '', outOfEvent: false },
        ],
      },
    ])
  })

  it('adds an empty Field of people at the end, notes only for each one, out of the Resumo', () => {
    const added = addPeopleField(addTextField(opened))

    expect(added.fields[2]).toEqual({
      type: 'PEOPLE',
      key: 'new-2',
      id: null,
      name: '',
      highlight: false,
      visibility: 'PRIVATE',
      people: [],
    })
  })

  it('adds a Participant at the end, and nothing for someone already in it', () => {
    const added = addParticipant(addParticipant(opened, 'field-3', LU), 'field-3', MATIAS)

    expect(people(added, 'field-3').map((p) => p.key)).toEqual([
      'user-3',
      'user-4',
      'name-1',
      'user-5',
    ])
    expect(people(added, 'field-3')[3]).toEqual({
      key: 'user-5',
      userId: 5,
      name: 'Lu Andrade',
      note: '',
      outOfEvent: false,
    })
  })

  it('adds a loose name, trimmed, and nothing for a blank one', () => {
    const added = addLooseName(opened, 'field-3', '  Dona Célia ')

    expect(people(added, 'field-3')[3]).toEqual({
      key: 'name-2',
      userId: null,
      name: 'Dona Célia',
      note: '',
      outOfEvent: false,
    })
    expect(addLooseName(opened, 'field-3', '   ')).toBe(opened)
  })

  it('takes someone out of the Field, out of the Event or not', () => {
    const taken = removePerson(removePerson(opened, 'field-3', 'user-4'), 'field-3', 'name-1')

    expect(people(taken, 'field-3').map((p) => p.name)).toEqual(['Matias Costa'])
  })

  it('writes the Personal note of one person', () => {
    const noted = editPersonalNote(opened, 'field-3', 'name-1', 'motorista local')

    expect(people(noted, 'field-3').map((p) => p.note)).toEqual([
      'dirigindo',
      '',
      'motorista local',
    ])
  })

  it('shows the notes to everyone in the item, or again only to each one', () => {
    const all = setNotesVisibility(opened, 'field-3', 'ALL')

    expect(all.fields[0]).toMatchObject({ visibility: 'ALL' })
    expect(setNotesVisibility(all, 'field-3', 'PRIVATE').fields[0]).toMatchObject({
      visibility: 'PRIVATE',
    })
  })
})

describe('itemDraftInput, the Fields of people', () => {
  const draft = addPeopleField({ ...filled, fields: [] })

  it('refuses a Field of people with no name on that Field', () => {
    expect(itemDraftInput(draft).errors).toEqual({ 'field:new-1': 'Dê um nome ao Field.' })
  })

  it('refuses a long loose name or Personal note on that Field', () => {
    const named = editField(draft, 'new-1', { name: 'Carro 2' })

    expect(itemDraftInput(addLooseName(named, 'new-1', 'x'.repeat(101))).errors).toEqual({
      'field:new-1': 'Use um nome solto de até 100 caracteres.',
    })
    const noted = editPersonalNote(
      addParticipant(named, 'new-1', LU),
      'new-1',
      'user-5',
      'x'.repeat(501),
    )
    expect(itemDraftInput(noted).errors).toEqual({
      'field:new-1': 'Use uma nota de até 500 caracteres.',
    })
  })
})

describe('fieldWrites, the Fields of people', () => {
  const opened = initialItemDraft(translado)

  it('creating, adds the Field with its people in order, the notes trimmed or null, and the visibility', () => {
    let draft = editField(addPeopleField(filled), 'new-1', { name: ' Quarto 101 ' })
    draft = addLooseName(addParticipant(draft, 'new-1', LU), 'new-1', 'Dona Célia')
    draft = editPersonalNote(draft, 'new-1', 'user-5', ' LOC4X2 ')
    draft = setNotesVisibility(draft, 'new-1', 'ALL')

    expect(fieldWrites(draft).add).toEqual([
      {
        key: 'new-1',
        input: {
          type: 'PEOPLE',
          name: 'Quarto 101',
          highlight: false,
          personalNotesVisibility: 'ALL',
          people: [
            { userId: 5, personalNote: 'LOC4X2' },
            { name: 'Dona Célia', personalNote: null },
          ],
        },
      },
    ])
  })

  it('editing, writes nothing when no one changed', () => {
    expect(fieldWrites(opened, translado)).toEqual({ remove: [], update: [], add: [], order: null })
  })

  it('sends the people whole when someone came, left or got a note, keeping who is out of the Event', () => {
    const draft = editPersonalNote(
      addParticipant(opened, 'field-3', LU),
      'field-3',
      'user-5',
      'janela',
    )

    expect(fieldWrites(draft, translado).update).toEqual([
      {
        id: 3,
        changes: {
          people: [
            { userId: 3, personalNote: 'dirigindo' },
            { userId: 4, personalNote: null },
            { name: 'Seu Raimundo', personalNote: null },
            { userId: 5, personalNote: 'janela' },
          ],
        },
      },
    ])
  })

  it('sends only the visibility when only it changed', () => {
    expect(fieldWrites(setNotesVisibility(opened, 'field-3', 'ALL'), translado).update).toEqual([
      { id: 3, changes: { personalNotesVisibility: 'ALL' } },
    ])
  })
})

describe('the Audience ("Quem vê")', () => {
  /** Saída Manaus goes with Bruno, Matias, Jacque and Lu; Tiago (9) stays home. */
  const going = [2, 3, 4, 5]
  const cantores: Team = { id: 4, name: 'Cantores', memberIds: [4, 5, 9] }
  const banda: Team = { id: 5, name: 'Banda', memberIds: [3] }
  const selected = (userIds: number[]): AudienceDraft => ({ kind: 'SELECTED', userIds })

  it('opens as "Todos que vão" for a new item, and as the item has it otherwise', () => {
    expect(empty.audience).toEqual({ kind: 'ALL', userIds: [] })
    expect(
      initialItemDraft({ ...passagem, audience: { kind: 'SELECTED', userIds: [5, 3] } }).audience,
    ).toEqual(selected([3, 5]))
  })

  it('expands a Team into its people who go, at that moment', () => {
    expect(teamParticipants(cantores, going)).toEqual([4, 5])
  })

  it('copies a Team into a chosen list, without repeating anyone, switching from "Todos"', () => {
    const everyone: AudienceDraft = { kind: 'ALL', userIds: [] }

    expect(copyTeam(everyone, cantores, going)).toEqual(selected([4, 5]))
    expect(copyTeam(selected([3, 5]), cantores, going)).toEqual(selected([3, 4, 5]))
  })

  it('tells a Team copied whole, and copying it again changes nothing, never undoing other choices', () => {
    const audience = copyTeam(selected([3, 4]), cantores, going)

    expect(teamCopied(audience, cantores, going)).toBe(true)
    expect(teamCopied(audience, banda, going)).toBe(true)
    expect(copyTeam(audience, cantores, going)).toEqual(selected([3, 4, 5]))
    expect(teamCopied(selected([4]), cantores, going)).toBe(false)
  })

  it('copies a Team from its chip: from "Todos" just the Team, on a list added, never taken out', () => {
    expect(copyTeamChip({ kind: 'ALL', userIds: [3] }, cantores, going)).toEqual(selected([4, 5]))
    expect(copyTeamChip(selected([3]), cantores, going)).toEqual(selected([3, 4, 5]))
    expect(copyTeamChip(selected([3, 4, 5]), cantores, going)).toEqual(selected([3, 4, 5]))
  })

  it('tells who of a chosen list no longer goes, and nobody for "Todos"', () => {
    expect(audienceGone(selected([3, 7, 9]), going)).toEqual([7, 9])
    expect(audienceGone(selected([3, 4]), going)).toEqual([])
    expect(audienceGone({ kind: 'ALL', userIds: [9] }, going)).toEqual([])
  })

  it('never takes a Team with no one going as copied', () => {
    expect(teamCopied(selected([]), { id: 7, name: 'Vazio', memberIds: [9] }, going)).toBe(false)
  })

  it('chooses and unchooses one person', () => {
    expect(togglePerson(selected([3]), 5)).toEqual(selected([3, 5]))
    expect(togglePerson(selected([3, 5]), 3)).toEqual(selected([5]))
  })

  it('keeps the chosen list while switching to "Todos" and back', () => {
    const everyone = setAudienceKind(selected([3, 5]), 'ALL')

    expect(everyone).toEqual({ kind: 'ALL', userIds: [3, 5] })
    expect(setAudienceKind(everyone, 'SELECTED')).toEqual(selected([3, 5]))
  })

  describe('how many it reaches', () => {
    const withCarro = (people: { userId: number | null; outOfEvent?: boolean }[]) =>
      initialItemDraft({
        ...translado,
        fields: [
          {
            id: 3,
            type: 'PEOPLE',
            name: 'Carro 1',
            highlight: false,
            personalNotesVisibility: 'PRIVATE',
            people: people.map(({ userId, outOfEvent = false }) => ({
              userId,
              name: 'x',
              personalNote: null,
              outOfEvent,
            })),
          },
        ],
      }).fields

    it('is everyone going for "Todos"', () => {
      expect(audienceReach({ kind: 'ALL', userIds: [3] }, [], going)).toBe(4)
    })

    it('counts the chosen and those in a Field of people, each once', () => {
      const fields = withCarro([{ userId: 3 }, { userId: 4 }])

      expect(audienceReach(selected([3, 5]), fields, going)).toBe(3)
    })

    it('leaves out loose names and whoever is out of the Event', () => {
      const fields = withCarro([{ userId: null }, { userId: 4, outOfEvent: true }, { userId: 9 }])

      expect(audienceReach(selected([5]), fields, going)).toBe(1)
    })
  })

  describe('the payload', () => {
    it('creating, sends a chosen list, and nothing for "Todos" (the API’s default)', () => {
      expect(itemDraftInput(filled).input).not.toHaveProperty('audience')
      expect(
        itemDraftInput({ ...filled, audience: { kind: 'ALL', userIds: [3] } }).input,
      ).not.toHaveProperty('audience')
      expect(itemDraftInput({ ...filled, audience: selected([3, 5]) }).input).toMatchObject({
        audience: { kind: 'SELECTED', userIds: [3, 5] },
      })
    })

    it('refuses a chosen list with nobody in it, sending nothing', () => {
      expect(itemDraftInput({ ...filled, audience: selected([]) })).toEqual({
        errors: { audience: 'Escolha quem vê, ou marque Todos.' },
        input: null,
      })
    })

    it('editing, sends the Audience only when it changed', () => {
      const chosen: EventItem = { ...passagem, audience: { kind: 'SELECTED', userIds: [5, 3] } }
      const opened = initialItemDraft(chosen)

      expect(itemDraftInput(opened, chosen).input).toBeNull()
      expect(
        itemDraftInput({ ...opened, audience: setAudienceKind(opened.audience!, 'ALL') }, chosen)
          .input,
      ).toEqual({ audience: { kind: 'ALL' } })
      expect(
        itemDraftInput({ ...opened, audience: togglePerson(opened.audience!, 4) }, chosen).input,
      ).toEqual({ audience: { kind: 'SELECTED', userIds: [3, 4, 5] } })
    })
  })

  describe('not told, or changed elsewhere, with the editor open', () => {
    const everyone: EventItem = { ...passagem, audience: { kind: 'ALL' } }
    const chosen: EventItem = { ...passagem, audience: { kind: 'SELECTED', userIds: [3, 5] } }
    const { audience: _, ...untold } = everyone

    it('never sends an Audience it was not told', () => {
      const opened = initialItemDraft(untold)

      expect(opened.audience).toBeNull()
      expect(itemDraftInput({ ...opened, name: 'Som' }, untold).input).toEqual({ name: 'Som' })
    })

    it('takes it from the read that tells it', () => {
      const { draft, base } = withItemReadAgain(
        { draft: initialItemDraft(untold), base: untold },
        chosen,
      )

      expect(draft.audience).toEqual(selected([3, 5]))
      expect(itemDraftInput(draft, base).input).toBeNull()
    })

    it('follows a list chosen elsewhere, never opening it back to "Todos"', () => {
      const opened = initialItemDraft(everyone)

      const { draft } = withItemReadAgain({ draft: opened, base: everyone }, chosen)

      expect(draft.audience).toEqual(selected([3, 5]))
      expect(itemDraftInput(draft, chosen).input).toBeNull()
    })

    it('keeps the one chosen here', () => {
      const typed = { ...initialItemDraft(everyone), audience: selected([4]) }

      const { draft, base } = withItemReadAgain({ draft: typed, base: everyone }, chosen)

      expect(itemDraftInput(draft, base).input).toEqual({
        audience: { kind: 'SELECTED', userIds: [4] },
      })
    })
  })

  it('puts a chosen person no longer going on "Quem vê"', () => {
    expect(errorsFromApi(new ApiError('NOT_A_PARTICIPANT', 'x'))).toEqual({
      audience:
        'Alguém escolhido em Quem vê não vai mais ao Event. Tire a pessoa marcada e salve de novo.',
    })
  })
})

describe('a save that may have been written, with others changing the item since', () => {
  const carro = translado.fields[0] as Extract<ItemField, { type: 'PEOPLE' }>
  const without: EventItem = {
    ...translado,
    fields: [{ ...carro, people: carro.people.slice(1) }],
  }
  const opened = initialItemDraft(translado)

  it('follows a person it did not touch, taken out and put back by another Owner', () => {
    const open = { draft: opened, base: translado, sent: { draft: opened, base: translado } }
    const { draft, base } = withItemReadAgain(withItemReadAgain(open, without), translado)

    expect(people(draft, 'field-3').map((p) => p.name)).toContain('Matias Costa')
    expect(fieldWrites(draft, base).remove).toEqual([])
    expect(base).toEqual(translado)
  })

  it('counts what it wrote only once: another Owner’s changes after it are followed', () => {
    const chosen = { kind: 'SELECTED' as const, userIds: [5] }
    const typed = { ...opened, audience: chosen }
    const mine = { ...translado, audience: chosen }
    let open: OpenDraft = {
      draft: typed,
      base: translado,
      sent: { draft: typed, base: translado },
    }
    for (const now of [mine, translado, mine]) open = withItemReadAgain(open, now)

    expect(open.draft.audience).toEqual(chosen)
    expect(itemDraftInput(open.draft, open.base).input).toBeNull()
  })
})

describe('a Personal note changed elsewhere with the editor open', () => {
  const carro = translado.fields[0] as Extract<ItemField, { type: 'PEOPLE' }>
  const now = {
    ...translado,
    fields: [
      { ...carro, people: carro.people.map((p) => ({ ...p, personalNote: 'no banco de trás' })) },
    ],
  }

  it('follows the one read, unless typed here', () => {
    const typed = editPersonalNote(initialItemDraft(translado), 'field-3', 'user-3', 'na frente')
    const { draft, base } = withItemReadAgain({ draft: typed, base: translado }, now)

    expect(people(draft, 'field-3').map((p) => p.note)).toEqual([
      'na frente',
      'no banco de trás',
      'no banco de trás',
    ])
    expect(base.fields).toEqual(now.fields)
  })
})

describe('a loose name linked with the editor open (PROJ-232)', () => {
  const LU_IN = { userId: 5, name: 'Lu Andrade', personalNote: null, outOfEvent: false }
  const withPeople = (change: (people: PeopleFieldPeople) => PeopleFieldPeople): EventItem => ({
    ...translado,
    fields: translado.fields.map((f) =>
      f.type === 'PEOPLE' ? { ...f, people: change(f.people) } : f,
    ),
  })
  type PeopleFieldPeople = Extract<EventItem['fields'][number], { type: 'PEOPLE' }>['people']
  /** As the API leaves it: Lu in the place of Seu Raimundo. */
  const linked = withPeople((all) => all.map((p) => (p.userId === null ? LU_IN : p)))
  const names = (draft: ItemDraft) => people(draft, 'field-3').map((p) => p.name)

  it('sees who is back in the Event, keeping the note typed', () => {
    const away = withPeople((all) => [...all, { ...LU_IN, outOfEvent: true }])
    const back = withPeople((all) => [...all, LU_IN])
    const opened = initialItemDraft(away)
    const lu = people(opened, 'field-3').find((p) => p.userId === 5)!
    const typed = editPersonalNote(opened, 'field-3', lu.key, 'dirigindo')

    const { draft } = withItemReadAgain({ draft: typed, base: away }, back)

    expect(people(draft, 'field-3').find((p) => p.userId === 5)).toMatchObject({
      note: 'dirigindo',
      outOfEvent: false,
    })
  })

  it('swaps the name in the draft, so the save writes no people', () => {
    const draft = linkLooseName(initialItemDraft(translado), 'Seu Raimundo', LU)

    expect(names(draft)).toEqual(['Matias Costa', 'Jacque Moreira', 'Lu Andrade'])
    expect(hasFieldWrites(fieldWrites(draft, linked))).toBe(false)
  })

  it('only takes the name out where the person already is', () => {
    const draft = linkLooseName(initialItemDraft(translado), 'Seu Raimundo', MATIAS)

    expect(names(draft)).toEqual(['Matias Costa', 'Jacque Moreira'])
  })

  it('joins the notes where the person already is, one typed and not saved too', () => {
    const noted = withPeople((all) =>
      all.map((p) => (p.userId === null ? { ...p, personalNote: 'chega às 6h' } : p)),
    )
    // As the API leaves it: the note of the name below the one saved.
    const joined = withPeople((all) =>
      all
        .filter((p) => p.userId !== null)
        .map((p) => (p.userId === 3 ? { ...p, personalNote: 'dirigindo\nchega às 6h' } : p)),
    )
    const opened = initialItemDraft(noted)
    const typed = editPersonalNote(opened, 'field-3', 'user-3', 'dirigindo a van ')
    const after = (draft: ItemDraft) =>
      withItemReadAgain(
        { draft: linkLooseName(draft, 'Seu Raimundo', MATIAS), base: noted },
        joined,
      )
    const noteOf = (draft: ItemDraft) => people(draft, 'field-3').find((p) => p.userId === 3)?.note

    const untouched = after(opened)
    expect(noteOf(untouched.draft)).toBe('dirigindo\nchega às 6h')
    expect(hasFieldWrites(fieldWrites(untouched.draft, untouched.base))).toBe(false)
    expect(noteOf(after(typed).draft)).toBe('dirigindo a van\nchega às 6h')
  })

  describe('loses no note when the item is read after the link', () => {
    /** Matias and Seu Raimundo with these notes; no name, once linked. */
    const withNotes = (matias: string | null, raimundo?: string | null) =>
      withPeople((all) =>
        all.flatMap((p) => {
          if (p.userId === 3) return [{ ...p, personalNote: matias }]
          if (p.userId !== null) return [p]
          return raimundo === undefined ? [] : [{ ...p, personalNote: raimundo }]
        }),
      )
    const base = withNotes('janela', 'às 6h')
    const opened = initialItemDraft(base)
    const raimundo = people(opened, 'field-3').find((p) => p.userId === null)!.key
    const type = (key: string, note: string, draft = opened) =>
      editPersonalNote(draft, 'field-3', key, note)
    const link = (draft: ItemDraft) => linkLooseName(draft, 'Seu Raimundo', MATIAS)
    const noteAfter = (draft: ItemDraft, now: EventItem) =>
      people(withItemReadAgain({ draft, base }, now).draft, 'field-3').find((p) => p.userId === 3)
        ?.note

    it.each([
      ['theirs changed elsewhere', link(opened), 'corredor\nàs 6h', 'corredor\nàs 6h'],
      ['the name’s changed elsewhere', link(opened), 'janela\nàs 7h', 'janela\nàs 7h'],
      ['the name’s typed here', link(type(raimundo, 'às 8h')), 'janela\nàs 6h', 'janela\nàs 8h'],
      ['theirs typed, no answer', type('user-3', 'corredor'), 'janela\nàs 6h', 'corredor\nàs 6h'],
      ['the name’s typed, no answer', type(raimundo, 'às 8h'), 'janela\nàs 6h', 'janela\nàs 8h'],
      ['none typed, no answer', opened, 'janela\nàs 6h', 'janela\nàs 6h'],
    ])('%s', (_case, draft, now, note) => {
      expect(noteAfter(draft, withNotes(now))).toBe(note)
    })

    it('linked with no answer to someone just added here, not saved yet', () => {
      const now = withPeople((all) =>
        all.map((p) => {
          if (p.userId === 3) return { ...p, personalNote: 'janela' }
          return p.userId === null ? { ...LU_IN, personalNote: 'às 6h' } : p
        }),
      )

      const read = withItemReadAgain({ draft: addParticipant(opened, 'field-3', LU), base }, now)

      expect(people(read.draft, 'field-3').find((p) => p.userId === 5)?.note).toBe('às 6h')
    })

    it.each([
      ['linked here', linkLooseName(opened, 'Seu Raimundo', LU)],
      ['no answer', opened],
    ])('changed elsewhere, for who takes the place of the name: %s', (_case, draft) => {
      const now = withPeople((all) =>
        all.map((p) => {
          if (p.userId === 3) return { ...p, personalNote: 'janela' }
          return p.userId === null ? { ...LU_IN, personalNote: 'às 7h' } : p
        }),
      )

      const read = withItemReadAgain({ draft, base }, now)

      expect(people(read.draft, 'field-3').find((p) => p.userId === 5)?.note).toBe('às 7h')
      expect(hasFieldWrites(fieldWrites(read.draft, read.base))).toBe(false)
    })
  })

  it('takes a link made elsewhere from the item read again, keeping what was typed', () => {
    const typed = addLooseName(
      removePerson(initialItemDraft(translado), 'field-3', 'user-4'),
      'field-3',
      'Dona Célia',
    )

    const read = withItemReadAgain({ draft: typed, base: translado }, linked)

    expect(names(read.draft)).toEqual(['Matias Costa', 'Lu Andrade', 'Dona Célia'])
    // Applied to the draft already swapped here, it changes nothing.
    expect(withItemReadAgain({ draft: read.draft, base: translado }, linked)).toEqual(read)
  })

  it('keeps out whoever took the place of a name the draft had taken out, others gone too', () => {
    const typed = removePerson(initialItemDraft(translado), 'field-3', 'name-1')
    const withoutJacque = withPeople(() => [
      { ...MATIAS, personalNote: null, outOfEvent: false },
      LU_IN,
    ])

    const { draft } = withItemReadAgain({ draft: typed, base: translado }, withoutJacque)

    expect(names(draft)).toEqual(['Matias Costa'])
  })
})
