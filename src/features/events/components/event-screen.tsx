import { useRouter } from 'expo-router'
import { Fragment, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'

import {
  Badge,
  Button,
  ConfirmSheet,
  ErrorState,
  Icon,
  ListSkeleton,
  Notice,
  QueryNotice,
} from '@/shared/components/ui'
import { errorMessage, loadErrorMessage } from '@/shared/lib/api-error'
import { autoTone } from '@/shared/domain/auto-tone'
import { roleIn } from '@/shared/domain/group-role'
import { periodLabel } from '@/shared/domain/local-dates'
import { eventPermissions, type EventPermissions } from '@/shared/domain/permissions'
import { gmtOffset } from '@/shared/domain/timezones'
import { useSession } from '@/shared/session'
import { fonts, palette, spacing, textStyles, useTheme } from '@/shared/theme'

import type { Event } from '../api'
import { showsAsFinished } from '../finished-event'
import { useEvent } from '../hooks/use-event'
import { useMarkSeen } from '../hooks/use-mark-seen'
import { standingRefusal, useMoveEvent, type EventMove } from '../hooks/use-move-event'
import { participantsAvailable, useGroupMembers, useParticipants } from '../hooks/use-participants'
import { usePullRefresh } from '../hooks/use-pull-refresh'
import { useSchedule } from '../hooks/use-schedule'
import { ITEM_STATE_MARKS } from '../item-state'
import { participantsWords } from '../participants-list'
import { assembleSchedule, type ItemLine } from '../schedule-lines'
import { eventSince } from '../since-last-seen'
import { CancelledNotice } from './cancelled-notice'
import { EventCover } from './event-cover'
import { EventName } from './event-name'
import { EventSummaryScreen } from './event-summary'
import { NotGoingScreen } from './not-going-screen'
import { WasText } from './was-text'

/**
 * An Event's screen (D-Rascunho, PROJ-217, PROJ-220): the cover in its automatic color, and the
 * card over it with the name, where and when in its timezone. Owners see the Draft, "Editar" and
 * the schedule in short (the General info and a line per day, with "+ Item" until the Event is
 * Cancelled; an item in Draft marked "RASCUNHO", a Cancelled one struck, "CANCELADO", as in the
 * Timeline), which opens the Timeline, and how many go, opening the Participants (PROJ-222). Its
 * Owners move it from the foot: "Publicar" a Draft, "Cancelar Event", "Descancelar" (stories 55
 * and 56); Cancelled, a notice says it will not happen. A Participant of a published Event sees
 * its Summary instead (`EventSummaryScreen`, PROJ-224); a Viewer who does not go, why they have
 * none (`NotGoingScreen`, PROJ-229); one who goes to a Draft, only where, when and how many go.
 * Opening it marks the Last seen of whoever opens it (story 36, PROJ-202), and where and when changed
 * since are struck over the current ones.
 */
export function EventScreen({ eventId }: { eventId: number }) {
  const { colors } = useTheme()
  const router = useRouter()
  const user = useSession((state) => state.session?.user)
  const event = useEvent(eventId)
  const refresh = usePullRefresh(eventId)
  const role = event.data && user ? roleIn(user, event.data.groupId) : null
  const can = event.data && role ? eventPermissions(role, event.data) : null
  const tone = autoTone(eventId)
  const hasFoot = !!can && (can.cancels || can.uncancels || can.publishes)
  useMarkSeen(eventId, { enabled: !!can })

  if (event.data && user && can && can.seesSchedule && !can.seesDrafts) {
    return <EventSummaryScreen event={event.data} viewerId={user.id} />
  }
  if (event.data && can?.notGoing) {
    return <NotGoingScreen event={event.data} />
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={[styles.scroll, hasFoot && styles.scrollOverFoot]}
        refreshControl={
          <RefreshControl
            refreshing={refresh.refreshing}
            onRefresh={refresh.onRefresh}
            tintColor={colors.action}
          />
        }
      >
        <EventCover tone={tone} height={146} cancelled={event.data?.cancelled}>
          {can?.editsEvent && (
            <Pressable
              onPress={() => router.push(`/events/${eventId}/edit`)}
              accessibilityRole="button"
              accessibilityLabel="Editar"
              style={styles.edit}
            >
              <Text style={styles.editLabel}>Editar</Text>
            </Pressable>
          )}
        </EventCover>

        <View style={styles.body}>
          {event.data ? (
            <>
              <EventCard event={event.data} draftShown={!!can?.seesDrafts} />
              {event.data.cancelled && <CancelledNotice hasSchedule={!!can?.seesSchedule} />}
              {participantsAvailable() && <ParticipantsLine event={event.data} />}
              {can?.seesDrafts && <ScheduleSummary event={event.data} editable={can.editsItems} />}
            </>
          ) : event.error ? (
            <ErrorState message={loadErrorMessage(event.error)} onRetry={() => event.refetch()} />
          ) : (
            <ListSkeleton />
          )}
        </View>
      </ScrollView>
      {event.data && can && hasFoot && <EventFoot event={event.data} can={can} />}
    </View>
  )
}

/**
 * The Owner's foot: "Cancelar Event", which asks first, and in Draft "Publicar" beside it
 * (D-Rascunho, stories 55 and 56); Cancelled, only "Descancelar" (D-Cancelado). A refusal is said
 * here until the next move, or until the Event is no longer in the state it was refused for.
 */
function EventFoot({ event, can }: { event: Event; can: EventPermissions }) {
  const { colors } = useTheme()
  const move = useMoveEvent(event)
  const refusal = standingRefusal(move.error, event)
  const [confirming, setConfirming] = useState(false)
  const pending = (to: EventMove) => move.isPending && move.variables === to
  const cancel = () => move.mutate('cancel', { onSettled: () => setConfirming(false) })

  return (
    <View style={[styles.foot, { backgroundColor: colors.bg }]}>
      {refusal ? <Notice message={errorMessage(refusal)} /> : null}
      {can.uncancels ? (
        <>
          <Button
            label="Descancelar"
            variant="secondary"
            loading={pending('uncancel')}
            onPress={() => move.mutate('uncancel')}
          />
          <Text style={[textStyles.caption, styles.footNote, { color: colors.textMuted }]}>
            Só Owners veem. O Event volta como estava.
          </Text>
        </>
      ) : (
        <View style={styles.footButtons}>
          {can.cancels && (
            <Button
              label="Cancelar Event"
              variant="danger"
              disabled={move.isPending}
              onPress={() => setConfirming(true)}
              style={styles.footButton}
            />
          )}
          {can.publishes && (
            <Button
              label="Publicar"
              loading={pending('publish')}
              onPress={() => move.mutate('publish')}
              style={styles.footButton}
            />
          )}
        </View>
      )}
      <ConfirmSheet
        visible={confirming}
        title={`Cancelar ${event.name}?`}
        message={`${
          event.state === 'DRAFT'
            ? 'O Group passa a ver o Event com o selo CANCELADO.'
            : 'Os Participants passam a ver o Event com o selo CANCELADO e a programação congelada.'
        } Nada é apagado, e dá para descancelar depois.`}
        confirmLabel="Cancelar Event"
        loading={pending('cancel')}
        onConfirm={cancel}
        onClose={() => setConfirming(false)}
      />
    </View>
  )
}

function EventCard({ event, draftShown }: { event: Event; draftShown: boolean }) {
  const theme = useTheme()
  const { colors } = theme
  const tone = autoTone(event.id)
  const { period } = event
  const draft = event.state === 'DRAFT' && draftShown
  const finished = showsAsFinished(event)
  const zone = (timezone: string) => gmtOffset(timezone, period.startDate)
  const where = [event.place, periodLabel(period), zone(period.timezone)]
  const since = eventSince(event, useSchedule(event.id).data)
  const zoneWas = since.timezone && zone(since.timezone)
  const was = [since.place, since.period, zoneWas !== where[2] && zoneWas].filter(Boolean)

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          boxShadow: `0 18px 32px -18px ${palette[tone][900]}80`,
        },
      ]}
    >
      {event.cancelled ? (
        <Badge label="CANCELADO" tone="red" />
      ) : (
        (draft || finished) && (
          <View style={styles.badges}>
            {draft && <Badge label="RASCUNHO · o Group vê só onde e quando" tone="gold" />}
            {finished && <Badge label="ENCERRADO" tone="gray" />}
          </View>
        )
      )}
      <EventName event={event} size={26} />
      <View>
        {was.length > 0 && <WasText value={was.join(' · ')} />}
        <Text style={[styles.where, { color: theme.badge(was.length > 0 ? 'coral' : tone).text }]}>
          {where.join(' · ')}
        </Text>
      </View>
    </View>
  )
}

/** D-Rascunho's "Participants": how many of the Group go ("20 de 30 do Group vão", or "na lista"). */
function ParticipantsLine({ event }: { event: Event }) {
  const theme = useTheme()
  const { colors } = theme
  const router = useRouter()
  const participants = useParticipants(event.id)
  const members = useGroupMembers(event.groupId)
  const badge = theme.badge(autoTone(event.id))
  const count =
    participants.data && members.data
      ? participantsWords(showsAsFinished(event)).count(
          participants.data.length,
          members.data.length,
        )
      : null

  return (
    <Pressable
      onPress={() => router.push(`/events/${event.id}/participants`)}
      accessibilityRole="button"
      accessibilityLabel={['Participants', count].filter(Boolean).join(', ')}
      style={[styles.participants, { backgroundColor: colors.surface }]}
    >
      <View style={[styles.participantsIcon, { backgroundColor: badge.bg }]}>
        <Icon name="people" color={badge.text} size={20} />
      </View>
      <View style={styles.participantsText}>
        <Text style={[styles.participantsTitle, { color: colors.text }]}>Participants</Text>
        {count && <Text style={[textStyles.caption, { color: colors.textMuted }]}>{count}</Text>}
      </View>
      <View style={styles.chevron}>
        <Icon name="back" color={colors.textMuted} size={18} strokeWidth={2} />
      </View>
    </Pressable>
  )
}

/** D-Rascunho's "Programação": the General info in a line, then one line per day with items. */
function ScheduleSummary({ event, editable }: { event: Event; editable: boolean }) {
  const { colors } = useTheme()
  const router = useRouter()
  const schedule = useSchedule(event.id)
  const openTimeline = () => router.push(`/events/${event.id}/timeline`)
  const lines = schedule.data && assembleSchedule(schedule.data, event.period)
  const rows = lines
    ? [
        ...(lines.generalInfo.length > 0
          ? [
              {
                key: 'info',
                label: 'INFO',
                items: lines.generalInfo,
                separator: ' · ',
                count: lines.generalInfo.length,
                outsidePeriod: false,
              },
            ]
          : []),
        ...lines.days.map((day) => ({
          key: day.date,
          label: day.heading,
          items: day.items,
          separator: ', ',
          count: day.items.length,
          outsidePeriod: day.outsidePeriod,
        })),
      ]
    : []

  return (
    <View style={[styles.schedule, { backgroundColor: colors.surface }]}>
      <View style={styles.scheduleHeader}>
        <Text accessibilityRole="header" style={[styles.scheduleTitle, { color: colors.text }]}>
          Programação
        </Text>
        {editable && (
          <Pressable
            onPress={() => router.push(`/events/${event.id}/items/new`)}
            accessibilityRole="button"
            accessibilityLabel="+ Item"
            style={[styles.addItem, { backgroundColor: colors.action }]}
          >
            <Text style={[styles.addItemLabel, { color: colors.onAction }]}>+ Item</Text>
          </Pressable>
        )}
      </View>
      <QueryNotice query={schedule} />
      {schedule.error && !schedule.data ? (
        <ErrorState message={loadErrorMessage(schedule.error)} onRetry={() => schedule.refetch()} />
      ) : !lines ? (
        <ListSkeleton />
      ) : lines.isEmpty ? (
        <Text style={[textStyles.body, styles.empty, { color: colors.textMuted }]}>
          Nenhum item ainda.
        </Text>
      ) : (
        <>
          {rows.map((row, i) => (
            <Pressable
              key={row.key}
              onPress={openTimeline}
              accessibilityRole="button"
              accessibilityLabel={[
                row.key === 'info' ? 'Informações gerais' : row.label,
                row.items.map(spokenName).join(', '),
                row.outsidePeriod ? 'fora do período' : `${row.count}`,
              ].join(', ')}
              style={[
                styles.scheduleRow,
                i < rows.length - 1 && { borderBottomWidth: 1, borderColor: colors.divider },
              ]}
            >
              <Text
                style={[
                  row.key === 'info' ? styles.infoLabel : styles.dayLabel,
                  {
                    color: row.outsidePeriod
                      ? palette.gold[700]
                      : row.key === 'info'
                        ? colors.textMuted
                        : palette[autoTone(event.id)][700],
                  },
                ]}
              >
                {row.label}
              </Text>
              <Text numberOfLines={1} style={[styles.rowNames, { color: colors.text }]}>
                {row.items.map((line, n) => (
                  <Fragment key={line.id}>
                    {n > 0 && row.separator}
                    <SummaryName line={line} />
                  </Fragment>
                ))}
              </Text>
              {row.outsidePeriod ? (
                <Badge label="FORA DO PERÍODO" tone="gold" />
              ) : (
                <Text style={[styles.rowCount, { color: colors.textMuted }]}>{row.count}</Text>
              )}
            </Pressable>
          ))}
          <Button label="Abrir a Timeline" variant="link" onPress={openTimeline} />
        </>
      )}
    </View>
  )
}

/** An item's name in the summary as the Timeline marks it: Draft "RASCUNHO", Cancelled struck. */
function SummaryName({ line }: { line: ItemLine }) {
  const theme = useTheme()
  const mark = ITEM_STATE_MARKS[line.state]
  if (!mark) return <Text>{line.name}</Text>
  const cancelled = line.state === 'CANCELLED'
  const badge = theme.badge(mark.tone)
  return (
    <>
      <Text style={cancelled && [styles.struck, { color: theme.colors.textMuted }]}>
        {line.name}
      </Text>{' '}
      <Text style={[textStyles.badge, { color: badge.text, backgroundColor: badge.bg }]}>
        {mark.badge}
      </Text>
    </>
  )
}

/** The name read out, its state after it: "Show (cancelado)". */
const spokenName = (line: ItemLine) => {
  const mark = ITEM_STATE_MARKS[line.state]
  return mark ? `${line.name} (${mark.spoken})` : line.name
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingBottom: 32 },
  scrollOverFoot: { paddingBottom: 140 },
  footButtons: { flexDirection: 'row', gap: 10 },
  footButton: { flex: 1 },
  footNote: { textAlign: 'center' },
  foot: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 20,
    paddingBottom: 32,
    gap: 8,
  },
  edit: {
    height: spacing.touchTarget,
    paddingHorizontal: 16,
    borderRadius: spacing.touchTarget / 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
  },
  editLabel: { fontFamily: fonts.sans600, fontSize: 14, color: '#FFFFFF' },
  body: { marginTop: -70, paddingHorizontal: 16, gap: 14 },
  card: { borderRadius: 24, padding: 16, gap: 8 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  struck: { textDecorationLine: 'line-through' },
  where: { fontFamily: fonts.sans600, fontSize: 14 },
  participants: {
    minHeight: 66,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  participantsIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  participantsText: { flex: 1 },
  participantsTitle: { fontFamily: fonts.sans600, fontSize: 16 },
  // The "back" chevron turned around: the icon set has no right-pointing one.
  chevron: { transform: [{ rotate: '180deg' }] },
  schedule: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 4 },
  scheduleHeader: {
    paddingTop: 12,
    paddingBottom: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  scheduleTitle: { fontFamily: fonts.sans700, fontSize: 16 },
  addItem: { height: 36, paddingHorizontal: 12, borderRadius: 18, justifyContent: 'center' },
  addItemLabel: { fontFamily: fonts.sans600, fontSize: 13 },
  empty: { paddingVertical: 12 },
  scheduleRow: {
    minHeight: spacing.touchTarget,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  infoLabel: { width: 52, fontFamily: fonts.sans700, fontSize: 11 },
  dayLabel: { width: 52, fontFamily: fonts.sans700, fontSize: 13 },
  rowNames: { flex: 1, fontFamily: fonts.sans600, fontSize: 15 },
  rowCount: { fontFamily: fonts.sans400, fontSize: 13 },
})
