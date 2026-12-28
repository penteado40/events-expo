import { useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Badge, Button, Notice, TextField } from '@/shared/components/ui'
import { autoTone } from '@/shared/domain/auto-tone'
import { dateFromTyping, typingTime } from '@/shared/domain/local-dates'
import { joinNames } from '@/shared/domain/plural'
import { TIMEZONE_CHOICES, timezoneCity, timezoneLabel } from '@/shared/domain/timezones'
import { networkError } from '@/shared/lib/api-error'
import { fonts, palette, spacing, textStyles, useTheme } from '@/shared/theme'

import type { Event, EventItem, EventItemChanges, NewItemInput } from '../api'
import {
  highlightAvailable,
  itemHighlightAvailable,
  peopleFieldsAvailable,
  personalNotesAvailable,
  useCreateItem,
  useUpdateItem,
  type ItemSave,
  type SaveAction,
} from '../hooks/use-item-writes'
import {
  participantsAvailable,
  useGroupMembers,
  useGroupTeams,
  useParticipants,
} from '../hooks/use-participants'
import { useSchedule } from '../hooks/use-schedule'
import {
  addAddressField,
  addLooseName,
  addParticipant,
  addPeopleField,
  addTextField,
  draftTimezone,
  editField,
  editPersonalNote,
  errorsFromApi,
  fieldErrorKey,
  fieldsNotIn,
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
  setAudienceKind,
  setNotesVisibility,
  toggleHighlight,
  toggleItemHighlight,
  withItemAfterFailure,
  withItemReadAgain,
  type FailedSave,
  type SentSave,
  type FieldTextChanges,
  type ItemDraft,
  type ItemDraftErrors,
} from '../item-draft'
import { itemsWithLooseName } from '../loose-names'
import { scheduleItems } from '../schedule-lines'
import {
  audienceChangedText,
  DRAFT_BADGE,
  emptiedAudienceText,
  lastChangeText,
  reachOf,
  sameReach,
  type Reach,
} from '../item-state'
import { AudienceChips, AudienceUntold } from './audience-chips'
import { AudienceSheet } from './audience-sheet'
import { EditableEvent, Waiting } from './editable-event'
import { DateField } from './date-field'
import { ItemFields } from './item-fields'
import { LinkLooseNameSheet } from './link-loose-name-sheet'
import { PlaceZone } from './place-zone'
import { SummarySwitch } from './summary-switch'
import { TimezoneSheet } from './timezone-sheet'

/**
 * "+ Item" (D-Editar, PROJ-220, PROJ-226): the Owner creates an Event item, born published in a
 * Draft Event and in Draft in a published one, where it is saved as is or published at once.
 */
export function NewItemScreen({ eventId }: { eventId: number }) {
  return <EditableEvent eventId={eventId}>{(event) => <NewItem event={event} />}</EditableEvent>
}

/** Editing an Event item's name, date, time and place, found in the schedule already read. */
export function EditItemScreen({ eventId, itemId }: { eventId: number; itemId: number }) {
  const schedule = useSchedule(eventId)
  const item = schedule.data && scheduleItems(schedule.data).find((i) => i.id === itemId)
  return (
    <EditableEvent eventId={eventId}>
      {(event) =>
        item?.state === 'CANCELLED' ? (
          <Waiting
            refused="Este item está cancelado. Descancele para editar."
            onRetry={() => schedule.refetch()}
          />
        ) : item ? (
          <EditItem event={event} item={item} />
        ) : (
          <Waiting
            error={schedule.error}
            gone={!!schedule.data}
            onRetry={() => schedule.refetch()}
          />
        )
      }
    </EditableEvent>
  )
}

function NewItem({ event }: { event: Event }) {
  const router = useRouter()
  const create = useCreateItem(event.id)
  const bornInDraft = event.state === 'PUBLISHED'
  return (
    <ItemEditorView
      event={event}
      title={`Novo item · ${event.name}`}
      saveLabel={bornInDraft ? 'Salvar' : 'Criar item'}
      inDraft={bornInDraft}
      saving={create.isPending}
      check={(draft) => itemDraftInput(draft)}
      send={({ input, ...save }) => (input ? create.mutateAsync({ input, ...save }) : null)}
      onSaved={() => router.back()}
    />
  )
}

function EditItem({ event, item }: { event: Event; item: EventItem }) {
  const router = useRouter()
  const update = useUpdateItem(event.id, item.id)
  return (
    <ItemEditorView<EventItemChanges>
      event={event}
      item={item}
      title={`Editar · ${event.name}`}
      saveLabel="Salvar"
      inDraft={item.state === 'DRAFT'}
      saving={update.isPending}
      check={(draft, base = item, now) => itemDraftInput(draft, base, now)}
      send={update.mutateAsync}
      onSaved={() => router.back()}
    />
  )
}

/** What a save writes, and the item as just read, with what someone else did meanwhile. */
type ToSave = { draft: ItemDraft; base?: EventItem; now?: EventItem }

type ItemEditorViewProps<Input> = {
  event: Event
  item?: EventItem
  /** Above the name: "Novo item · Saída Manaus". */
  title: string
  saveLabel: string
  /** An item in Draft (or born in Draft): "RASCUNHO" on the cover, and "Publicar" by "Salvar". */
  inDraft: boolean
  saving: boolean
  /** `base` is the item as the draft knows it, to send only what changed; `now`, as just read. */
  check: (
    draft: ItemDraft,
    base?: EventItem,
    now?: EventItem,
  ) => { errors: ItemDraftErrors; input: Input | null }
  /** The item's payload (`null`: nothing of it changed), its Fields' writes, and the action. */
  send: (save: ItemSave<Input | null>) => Promise<unknown> | null
  onSaved: () => void
}

/**
 * The fields of D-Editar: on the cover in the Event's color, the name and when (the day and the
 * local time, both optional, the time only with a day); below, "Quem vê", the Audience in chips
 * (PROJ-233, PROJ-272), "No Resumo" for the item itself (ADR-0021), where (the place's name and,
 * hidden unless it differs, its timezone), and the text and address Fields (PROJ-223) and the
 * Fields of people (PROJ-225). An item in Draft is saved as it is or
 * published with what changed (PROJ-226). An item already written ends with who changed it last
 * and when, "Alterado por Bruno Reis há 2 h" (PROJ-234).
 */
function ItemEditorView<Input extends NewItemInput | EventItemChanges>({
  event,
  item,
  title,
  saveLabel,
  inDraft,
  saving,
  check,
  send,
  onSaved,
}: ItemEditorViewProps<Input>) {
  const theme = useTheme()
  const { colors } = theme
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const [draft, setDraft] = useState<ItemDraft>(() => initialItemDraft(item))
  const [errors, setErrors] = useState<ItemDraftErrors>({})
  const [picking, setPicking] = useState(false)
  const [choosingAudience, setChoosingAudience] = useState(false)
  const [action, setAction] = useState<SaveAction>('save')
  // What the draft is compared with: the item as it opened, only its people and who sees it read
  // again since.
  const [base, setBase] = useState(item)
  const [read, setRead] = useState(item)
  // The last save, until the item is read after it: what it wrote is not someone else's.
  const [sent, setSent] = useState<SentSave | null>(null)
  if (item && item !== read) {
    setRead(item)
    if (base) {
      const next = withItemReadAgain({ draft, base, sent }, item)
      setDraft(next.draft)
      setBase(next.base)
      setSent(next.sent ?? null)
    }
  }
  /** What is on screen, for a save that waited for a read; `null` once the editor is closed. */
  const latest = useRef<{ draft: ItemDraft; base?: EventItem; sent: SentSave | null } | null>(null)
  useEffect(() => {
    latest.current = { draft, base, sent }
    return () => {
      latest.current = null
    }
  }, [draft, base, sent])
  const schedule = useSchedule(event.id)
  const [readingAgain, setReadingAgain] = useState(false)
  // A read saved on the device may not tell who sees the item: "Quem vê" waits for one that does.
  const audienceUntold = !draft.audience
  const { refetch: readSchedule } = schedule
  useEffect(() => {
    if (audienceUntold) void readSchedule({ cancelRefetch: false })
  }, [audienceUntold, readSchedule])
  /** The loose name being linked, with the items to show while the sheet goes away. */
  const [linking, setLinking] = useState<{ name: string; items: EventItem[]; n: number }>()
  const [linkOpen, setLinkOpen] = useState(false)
  const canAddPeopleFields = peopleFieldsAvailable()
  const canChooseParticipants = canAddPeopleFields && participantsAvailable()
  const canChooseAudience = participantsAvailable()
  const participants = useParticipants(event.id, {
    enabled: canChooseParticipants || canChooseAudience,
  })
  const teams = useGroupTeams(event.groupId, { enabled: canChooseAudience })
  const members = useGroupMembers(event.groupId, { enabled: canChooseAudience })
  const participantChoices = participants.data?.map(({ userId, name }) => ({ userId, name }))
  const tone = autoTone(event.id)
  const [from, to] = theme.cover(tone)
  const muted = palette[tone][100]

  const edit =
    <K extends keyof ItemDraft>(key: K) =>
    (value: ItemDraft[K]) => {
      setDraft((current) => ({ ...current, [key]: value }))
      setErrors((current) => ({ ...current, [key]: undefined, form: undefined }))
    }
  const editFields = (change: (draft: ItemDraft) => ItemDraft, key?: string) => {
    setDraft(change)
    if (key)
      setErrors((current) => ({ ...current, [fieldErrorKey(key)]: undefined, form: undefined }))
  }
  /**
   * The draft to save and what to compare it with; `null` once the editor is closed. What is
   * written whole needs the item read again first, or it would undo what was done elsewhere: the
   * people of a Field (a loose name linked on another device meanwhile would come back in the
   * person's place), the place, and the order of the Fields, which takes all the item has. With no
   * answer, what was read before stands. Publishing always reads it first, and needs the answer
   * (else `null`): who sees the item may have changed, and publishing opens it to them.
   */
  const readToSave = async (chosen: SaveAction): Promise<ToSave | null> => {
    const publishing = chosen === 'saveAndPublish'
    const writesWhole = () => {
      const { update, order } = fieldWrites(draft, base)
      const place = 'place' in (check(draft, base).input ?? {})
      return place || order !== null || update.some(({ changes }) => 'people' in changes)
    }
    if (!base || !(publishing || writesWhole())) return { draft, base }
    setReadingAgain(true)
    const { data, isSuccess } = await schedule.refetch()
    const open = latest.current
    if (!open) return null
    setReadingAgain(false)
    if (publishing && !isSuccess) return null
    const now = data && scheduleItems(data).find((i) => i.id === base.id)
    if (!now || !open.base) return open
    return { ...withItemReadAgain({ draft: open.draft, base: open.base }, now), now }
  }
  /**
   * A save that failed halfway wrote some of it: what it sent is compared with the item read now,
   * or the next try would write that again. `null` with no answer (`failedSave` stays, and the next
   * try reads before writing) or once the editor is closed.
   */
  const failedSave = useRef<FailedSave | null>(null)
  const readAfterFailure = async (failed: FailedSave): Promise<ToSave | null> => {
    if (!base) return null
    failedSave.current = failed
    setReadingAgain(true)
    const { data, isSuccess } = await schedule.refetch()
    const open = latest.current
    if (!open) return null
    setReadingAgain(false)
    if (!isSuccess) return null
    failedSave.current = null
    setSent(null)
    const now = scheduleItems(data).find((i) => i.id === base.id)
    if (!now || !open.base) return open
    const next = withItemAfterFailure(
      { draft: open.draft, base: open.base, sent: open.sent },
      now,
      failed,
    )
    setDraft(next.draft)
    setBase(next.base)
    return { ...next, now }
  }
  /**
   * Whom the last "Quem vê mudou" said, and whom the screen showed with it: pressed again with the
   * same on screen, it is confirmed.
   */
  const told = useRef<{ reach: Reach; shown: Reach | null } | null>(null)
  const submit = async (chosen: SaveAction) => {
    setAction(chosen)
    const { errors: found } = check(draft, base)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    const toSave: ToSave | null = await (failedSave.current
      ? readAfterFailure(failedSave.current)
      : readToSave(chosen))
    if (!toSave) {
      // Closed, nothing shows; still open, there was no answer to compare the draft with.
      if (latest.current) setErrors(errorsFromApi(networkError()))
      return
    }
    // Checked again: it may have been typed in while the item was read.
    const checked = check(toSave.draft, toSave.base, toSave.now)
    setErrors(checked.errors)
    if (Object.keys(checked.errors).length > 0) return
    // Whom publishing would reach, others' new Fields included, against what is on screen.
    const { base: known, now } = toSave
    const others = known && now ? fieldsNotIn(known, now) : []
    // One another Owner deleted lets nobody see the item.
    const inEditor = toSave.draft.fields.filter(
      ({ id }) => id === null || !now || now.fields.some((f) => f.id === id),
    )
    const reach = reachOf({
      audience: toSave.draft.audience,
      fields: [...inEditor, ...others],
    })
    const shown = reachOf(draft)
    const confirmed =
      !!told.current && sameReach(reach, told.current.reach) && sameReach(shown, told.current.shown)
    const seen = sameReach(reach, shown) || confirmed
    if (toSave.base && chosen === 'saveAndPublish' && reach && !seen) {
      told.current = { reach, shown: reachOf(toSave.draft) }
      setDraft(toSave.draft)
      setBase(toSave.base)
      const text = audienceChangedText(reach, participantChoices)
      setErrors(participantChoices ? { audience: text } : { form: text })
      // Who was chosen may have just come into the Event.
      void participants.refetch()
      return
    }
    const fields = fieldWrites(toSave.draft, known, now)
    if (!checked.input && !hasFieldWrites(fields) && chosen === 'save') return onSaved()
    const added = new Map<string, number>()
    const sending = known && { draft: toSave.draft, base: known }
    if (sending) setSent(sending)
    try {
      await send({ input: checked.input, fields, action: chosen, added })
      onSaved()
    } catch (error) {
      const refused = errorsFromApi(error)
      setErrors(refused)
      // Someone chosen left the Event meanwhile: read who goes again, to mark them in "Quem vê".
      if (refused.audience) void participants.refetch()
      const failed = error instanceof FieldWriteError ? error.key : undefined
      if (sending) await readAfterFailure({ sent: sending, added, failed })
    }
  }

  const busy = saving || readingAgain
  const linkedItems =
    linkOpen && linking && schedule.data
      ? itemsWithLooseName(schedule.data, linking.name)
      : (linking?.items ?? [])
  const eventTimezone = event.period.timezone
  // The offsets shown are those of the item's day, or of the Event's first day without one.
  const offsetOn = dateFromTyping(draft.date) ?? event.period.startDate
  const placeTimezoneLabel = (choice: string | null) =>
    choice === null
      ? `Fuso do Event · ${timezoneLabel(eventTimezone, offsetOn)}`
      : timezoneLabel(choice, offsetOn)
  const choices: readonly (string | null)[] = [
    null,
    ...(draft.placeTimezone && !TIMEZONE_CHOICES.some((tz) => tz === draft.placeTimezone)
      ? [draft.placeTimezone]
      : []),
    ...TIMEZONE_CHOICES,
  ]
  // "Fuso do Event · São Paulo · trocar" while the place has no zone of its own; open, with the
  // chosen zone, when it differs from the Event's.
  const zoneOpen = placeZoneDiffers(draft, eventTimezone)
  const highlightedFields = highlightedBy(draft)
  const timeLabel = `Hora · ${timezoneCity(draftTimezone(draft, eventTimezone))}`
  const lastChange = item && lastChangeText(item, new Date())
  // Only while the list is as the last one leaving the Event left it, not emptied here.
  const emptied =
    base && emptiedAudienceText({ audience: base.audience, fields: [] })
      ? emptiedAudienceText(draft, {
          published: event.state === 'PUBLISHED' && item?.state === 'PUBLISHED',
        })
      : null

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.screen, { backgroundColor: colors.bg }]}
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
        <View
          style={[
            styles.header,
            {
              paddingTop: insets.top + 8,
              backgroundImage: `linear-gradient(160deg, ${from}, ${to})`,
            },
          ]}
        >
          <View style={styles.bar}>
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Cancelar"
              style={styles.cancel}
            >
              <Text style={styles.cancelLabel}>Cancelar</Text>
            </Pressable>
            {inDraft && <Badge label={DRAFT_BADGE} tone="gold" />}
          </View>
          <Text style={[styles.headerNote, { color: muted }]}>{title}</Text>
          <TextInput
            value={draft.name}
            onChangeText={edit('name')}
            placeholder="Nome do item"
            placeholderTextColor={muted}
            accessibilityLabel="Nome do item"
            autoCapitalize="sentences"
            returnKeyType="next"
            style={styles.nameInput}
          />
          {errors.name && (
            <Text accessibilityLiveRegion="polite" style={styles.headerError}>
              {errors.name}
            </Text>
          )}
          <View style={styles.row}>
            <View style={styles.half}>
              <DateField
                label="Dia"
                value={draft.date}
                onChange={edit('date')}
                error={errors.date}
                opensOn={event.period.startDate}
                variant="cover"
              />
            </View>
            <View style={styles.half}>
              <TextField
                label={timeLabel}
                value={draft.time}
                onChangeText={(text) => edit('time')(typingTime(text))}
                error={errors.time}
                placeholder="hh:mm"
                keyboardType="number-pad"
                variant="cover"
              />
            </View>
          </View>
          <Text style={[styles.headerNote, { color: muted }]}>
            Sem dia, o item fica nas informações gerais. Sem hora, fica &quot;a definir&quot;.
          </Text>
        </View>

        <View style={styles.body}>
          {itemHighlightAvailable() && (
            <View style={styles.summaryRow}>
              <SummarySwitch
                label="Item no Resumo"
                value={draft.highlight}
                onToggle={() => setDraft(toggleItemHighlight)}
              />
              {highlightedFields.length > 0 && (
                <Text style={[textStyles.caption, styles.summaryText, { color: colors.textMuted }]}>
                  {`Já aparece no Resumo por causa de ${joinNames(highlightedFields)}`}
                </Text>
              )}
            </View>
          )}
          {canChooseAudience && !draft.audience && <AudienceUntold reading={schedule.isFetching} />}
          {canChooseAudience && participantChoices && draft.audience && (
            <AudienceChips
              audience={draft.audience}
              fields={draft.fields}
              participants={participantChoices}
              teams={teams.data ?? []}
              members={members.data}
              warning={emptied && `${emptied} Escolha alguém ou Todos.`}
              error={errors.audience}
              onChange={edit('audience')}
              onMore={() => setChoosingAudience(true)}
            />
          )}

          <Text style={[styles.section, styles.where, { color: colors.text }]}>Onde</Text>
          <TextField
            label="Nome do lugar"
            value={draft.placeName}
            onChangeText={edit('placeName')}
            error={errors.placeName}
            autoCapitalize="words"
          />
          <PlaceZone
            open={zoneOpen}
            eventTimezone={eventTimezone}
            zoneLabel={placeTimezoneLabel(draft.placeTimezone)}
            error={errors.placeTimezone}
            onPick={() => setPicking(true)}
          />

          <ItemFields
            fields={draft.fields}
            errors={errors}
            canAddPeopleFields={canAddPeopleFields}
            canHighlight={highlightAvailable()}
            canWriteNotes={personalNotesAvailable()}
            participants={canChooseParticipants ? participantChoices : null}
            onAdd={() => editFields(addTextField)}
            onAddAddress={() => editFields(addAddressField)}
            onAddPeople={() => editFields(addPeopleField)}
            onEdit={(key, changes: FieldTextChanges) =>
              editFields((d) => editField(d, key, changes), key)
            }
            onToggleHighlight={(key) => editFields((d) => toggleHighlight(d, key))}
            onMove={(key, by) => editFields((d) => moveField(d, key, by))}
            onRemove={(key) => editFields((d) => removeField(d, key), key)}
            peopleActions={{
              onAddParticipant: (key, person) =>
                editFields((d) => addParticipant(d, key, person), key),
              onAddLooseName: (key, name) => editFields((d) => addLooseName(d, key, name), key),
              onRemovePerson: (key, personKey) =>
                editFields((d) => removePerson(d, key, personKey), key),
              onEditNote: (key, personKey, note) =>
                editFields((d) => editPersonalNote(d, key, personKey, note), key),
              onVisibility: (key, visibility) =>
                editFields((d) => setNotesVisibility(d, key, visibility), key),
              canLink: (name) =>
                canChooseParticipants &&
                !!participantChoices &&
                !!schedule.data &&
                itemsWithLooseName(schedule.data, name).length > 0,
              onLink: (name) => {
                if (!schedule.data) return
                const items = itemsWithLooseName(schedule.data, name)
                // Read again: the link also reaches an item that got the name meanwhile.
                void schedule.refetch()
                setLinking((last) => ({ name, items, n: (last?.n ?? 0) + 1 }))
                setLinkOpen(true)
              },
            }}
          />
          {errors.form && <Notice message={errors.form} />}
          {lastChange && (
            <Text style={[styles.lastChange, { color: colors.textMuted }]}>{lastChange}</Text>
          )}
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
        <Button
          label={saveLabel}
          variant={inDraft ? 'secondary' : 'primary'}
          loading={busy && action === 'save'}
          disabled={busy}
          onPress={() => submit('save')}
          style={styles.footerButton}
        />
        {inDraft && (
          <Button
            label="Publicar"
            loading={busy && action === 'saveAndPublish'}
            disabled={busy}
            onPress={() => submit('saveAndPublish')}
            style={styles.publish}
          />
        )}
      </View>

      {linking && participantChoices && (
        <LinkLooseNameSheet
          // Each opening starts from choosing who.
          key={linking.n}
          visible={linkOpen}
          event={event}
          name={linking.name}
          items={linkedItems}
          reading={schedule.isFetching}
          participants={participantChoices}
          onLinked={(person) => {
            editFields((d) => linkLooseName(d, linking.name, person))
            setLinking({ ...linking, items: linkedItems })
            setLinkOpen(false)
          }}
          onClose={() => setLinkOpen(false)}
        />
      )}
      <TimezoneSheet
        visible={picking}
        title="Fuso do lugar"
        value={draft.placeTimezone}
        choices={choices}
        labelOf={placeTimezoneLabel}
        // The Event's own zone is no zone of the place's own: it stays `null`.
        onChoose={(zone) => edit('placeTimezone')(zone === eventTimezone ? null : zone)}
        onClose={() => setPicking(false)}
      />
      {canChooseAudience && participantChoices && draft.audience && (
        <AudienceSheet
          visible={choosingAudience}
          itemName={draft.name}
          // "+ pessoa" adds to a chosen list, so it opens on one, even from "Todos".
          audience={setAudienceKind(draft.audience, 'SELECTED')}
          fields={draft.fields}
          participants={participantChoices}
          teams={teams.data ?? []}
          onApply={(audience) => {
            edit('audience')(audience)
            setChoosingAudience(false)
          }}
          onClose={() => setChoosingAudience(false)}
        />
      )}
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingBottom: 24 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 10,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cancel: {
    minWidth: 72,
    height: spacing.touchTarget,
    justifyContent: 'center',
  },
  cancelLabel: { fontFamily: fonts.sans400, fontSize: 15, color: '#FFFFFF' },
  headerNote: { fontFamily: fonts.sans400, fontSize: 13 },
  nameInput: {
    fontFamily: fonts.sans700,
    fontSize: 28,
    lineHeight: 34,
    color: '#FFFFFF',
    padding: 0,
  },
  headerError: { fontFamily: fonts.sans600, fontSize: 13, color: palette.red[100] },
  body: { paddingHorizontal: 20, paddingTop: 16, gap: 12 },
  section: { fontFamily: fonts.sans700, fontSize: 16 },
  where: { marginTop: 4 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  summaryText: { flex: 1, gap: 2 },
  row: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  picker: {
    borderWidth: 1.5,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pickerText: { flex: 1, gap: 2 },
  pickerLabel: { fontFamily: fonts.sans600, fontSize: 12 },
  pickerValue: { fontFamily: fonts.sans400, fontSize: 16 },
  error: { fontFamily: fonts.sans400, fontSize: 13, lineHeight: 18 },
  lastChange: { fontFamily: fonts.sans400, fontSize: 12 },
  footer: { paddingHorizontal: 20, paddingTop: 8, flexDirection: 'row', gap: 10 },
  footerButton: { flex: 1 },
  publish: { flex: 1.4 },
})
