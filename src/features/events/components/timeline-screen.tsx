import { useRouter } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import {
  BackButton,
  Badge,
  Button,
  ConfirmSheet,
  ErrorState,
  Icon,
  Notice,
  OfflineNotice,
  Sheet,
  TimelineSkeleton,
} from '@/shared/components/ui'
import { loadErrorMessage, networkError } from '@/shared/lib/api-error'
import { autoTone } from '@/shared/domain/auto-tone'
import { groupNameIn, roleIn, type GroupRole } from '@/shared/domain/group-role'
import { deviceToday, longDate, timeIn, todayIn, weekday } from '@/shared/domain/local-dates'
import { eventPermissions, type EventPermissions } from '@/shared/domain/permissions'
import { useSession } from '@/shared/session'
import { fonts, palette, spacing, textStyles, useTheme, type Tone } from '@/shared/theme'

import type { Event } from '../api'
import type { EventItem } from '../schemas'
import { showsAsFinished } from '../finished-event'
import { useEvent } from '../hooks/use-event'
import { groupEventsQueryKey } from '../hooks/use-group-events'
import { useMarkSeen } from '../hooks/use-mark-seen'
import { useItemOrderFailure } from '../hooks/use-item-order'
import { useDeleteItem, useMoveItem, type ItemMove } from '../hooks/use-item-writes'
import { useParticipants } from '../hooks/use-participants'
import { usePullRefresh } from '../hooks/use-pull-refresh'
import { useSchedule } from '../hooks/use-schedule'
import { orderBlocks } from '../item-order'
import {
  audienceChangedText,
  audienceMark,
  DRAFT_BADGE,
  emptiedAudienceText,
  hasActions,
  highlightMark,
  ITEM_STATE_MARKS,
  itemActions,
  lastChangeText,
  oldStateMark,
  reachOf,
  sameReach,
} from '../item-state'
import { lastRead, type LastRead } from '../last-read'
import { isAhead, personalItem, removedFieldSpoken, textHighlights } from '../personal-schedule'
import {
  assembleSchedule,
  isNotOutYet,
  type DayLines,
  type ItemLine,
  type ScheduleLines,
  scheduleItems,
} from '../schedule-lines'
import { spokenLine, spokenText, type MarkedText } from '../since-last-seen'
import { CancelledNotice } from './cancelled-notice'
import { coverStatusBar } from './event-cover'
import { EVENT_TAB_BAR_SPACE, EventTabBar } from './event-tab-bar'
import { MarkedLine } from './marked-line'
import { NoScheduleYet } from './no-schedule-yet'
import { NotGoingScreen } from './not-going-screen'
import { WasText } from './was-text'

/**
 * The Owner's Timeline (D-Timeline, PROJ-220, PROJ-234): the whole schedule, Drafts and every
 * Audience included, the General info, then day by day, each item at the local time of its place,
 * the untimed ("a definir") first; a day outside the Event's period is marked. A day picker on the
 * cover jumps to its day. An item in Draft has "RASCUNHO"; a Cancelled one "CANCELADO" and its name
 * struck; one of a chosen list, how many it has ("SÓ 3 PESSOAS"). An item with actions for the
 * person (`itemActions`: editar, publicar, cancelar, descancelar, apagar) opens them, with its last
 * change; a Cancelled Event has none, and a notice says it will not happen. A Participant of a
 * published Event (PROJ-224) sees the items that reach them, each with their own Fields of people
 * ("Seu carro: Carro 1 - EC"), opening the item, and the Event's bar below. Since the Last seen
 * (stories 32–35), a changed item has what was seen struck beside what is now, in coral; a new one
 * "NOVO"; one that no longer reaches the person stays as a ghost, struck, "você não está mais neste
 * item" ("item apagado" for the production, whom every item reaches); one published or uncancelled
 * has its old badge struck. Opening it marks the Last seen, the production's too (PROJ-202). With
 * no items for them, it says the schedule is not out yet (story 49); a Viewer who does not go sees
 * why they have none (`NotGoingScreen`).
 */
export function TimelineScreen({
  eventId,
  embedded = false,
  visited = true,
}: {
  eventId: number
  /**
   * Inside the Group's "Agora" tab (D-Hoje-Andamento): the Group's bar stays, so no Event bar and
   * no way back; the header says the Group and today's date, and "AGORA" by the name.
   */
  embedded?: boolean
  /** False while the person is in another tab: the visit to the Event is over (`useMarkSeen`). */
  visited?: boolean
}) {
  const { colors } = useTheme()
  const user = useSession((state) => state.session?.user)
  const event = useEvent(eventId)
  const role = event.data && user ? roleIn(user, event.data.groupId) : null
  const can = event.data && role ? eventPermissions(role, event.data) : null
  const schedule = useSchedule(eventId, { enabled: !!can?.seesSchedule })
  useMarkSeen(eventId, { enabled: !!can && visited })

  // In "Agora", the Group's list still said they go: read again, it leaves this Event.
  const client = useQueryClient()
  const staleListOf = embedded && can?.notGoing ? event.data?.groupId : undefined
  useEffect(() => {
    if (staleListOf === undefined) return
    void client.invalidateQueries({ queryKey: groupEventsQueryKey(staleListOf) })
  }, [client, staleListOf])

  if (event.data && can?.notGoing) {
    return <NotGoingScreen event={event.data} />
  }
  if (can && !can.seesSchedule) {
    return (
      <View style={[styles.screen, styles.padded, { backgroundColor: colors.bg }]}>
        <Text style={[textStyles.body, { color: colors.textMuted }]}>
          A programação aparece aqui quando o Event for publicado.
        </Text>
      </View>
    )
  }
  if (event.data && schedule.data && role && can && user) {
    // A failed re-read leaves the last one on screen: say so, and when it is from.
    const offline = lastRead([event, schedule])
    return (
      <Timeline
        event={event.data}
        lines={assembleSchedule(schedule.data, event.data.period, { withRemoved: true })}
        role={role}
        can={can}
        viewerId={user.id}
        embedded={embedded}
        orders={orderBlocks(schedule.data).length > 0}
        offline={offline}
      />
    )
  }
  const error = event.error ?? schedule.error
  return (
    <View style={[styles.screen, styles.padded, { backgroundColor: colors.bg }]}>
      {error ? (
        <ErrorState
          message={loadErrorMessage(error)}
          onRetry={() => (event.error ? event.refetch() : schedule.refetch())}
        />
      ) : (
        <TimelineSkeleton />
      )}
    </View>
  )
}

function Timeline({
  event,
  lines,
  role,
  can,
  viewerId,
  embedded,
  orders,
  offline,
}: {
  event: Event
  lines: ScheduleLines
  role: GroupRole
  can: EventPermissions
  viewerId: number
  embedded: boolean
  /** Whether some of the items can be put in order by hand: the time does not decide them all. */
  orders: boolean
  /** The last read is what shows: when it is from, and how to read again. */
  offline: LastRead | null
}) {
  const theme = useTheme()
  const { colors } = theme
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const scroll = useRef<ScrollViewInstance>(null)
  const refresh = usePullRefresh(event.id)
  const dayTops = useRef(new Map<string, number>())
  const today = todayIn(event.period.timezone, new Date())
  // Opened on today's day, once: later layouts (a refresh) leave the scroll where the person is.
  const scrolledToToday = useRef(false)
  const groupName = useSession((state) => groupNameIn(state.session?.user, event.groupId))
  const orderFailure = useItemOrderFailure(event.id)
  const [chosen, setChosen] = useState<ItemLine | null>(null)
  const [selectedDay, setSelectedDay] = useState<string | null>(
    initialDay(lines, event.period.timezone),
  )
  const tone = autoTone(event.id)
  const [from, to] = theme.cover(tone)
  const muted = palette[tone][100]
  // Only the name in the header, too thin where the device draws no status bar: keeps the frame's.
  // Only of a Finished event: PROJ-309 leaves the others as they are.
  const tallHeader = lines.isEmpty && showsAsFinished(event)
  const editable = can.editsItems
  // The production opens an item's actions; whoever goes, the item itself.
  const production = can.seesDrafts
  const openItem = (line: ItemLine) => router.push(`/events/${event.id}/items/${line.id}`)
  const onPressFor = (line: ItemLine) =>
    line.since?.kind === 'removed'
      ? undefined
      : !production
        ? openItem
        : hasActions(itemActions(role, event, line.state))
          ? setChosen
          : undefined
  const yoursOf = (line: ItemLine) => (production ? [] : personalItem(line.item, viewerId).yours)

  const jumpTo = (date: string) => {
    setSelectedDay(date)
    const top = dayTops.current.get(date)
    if (top !== undefined) scroll.current?.scrollTo({ y: top, animated: true })
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView
        ref={scroll}
        testID="timeline-scroll"
        refreshControl={
          <RefreshControl
            refreshing={refresh.refreshing}
            onRefresh={() => {
              orderFailure.dismiss()
              return refresh.onRefresh()
            }}
            tintColor={colors.action}
          />
        }
        contentContainerStyle={[
          styles.scroll,
          !production && { paddingBottom: EVENT_TAB_BAR_SPACE },
        ]}
      >
        <View
          testID="timeline-header"
          style={[
            styles.header,
            {
              paddingTop: (tallHeader ? coverStatusBar(insets.top) : insets.top) + 8,
              backgroundImage: `linear-gradient(160deg, ${from}, ${to})`,
            },
          ]}
        >
          {embedded ? (
            <>
              <View style={styles.bar}>
                <Text numberOfLines={1} style={[styles.context, { color: muted }]}>
                  {[groupName, longDate(deviceToday(new Date()))].filter(Boolean).join(' · ')}
                </Text>
                {editable && (
                  <AddItem onPress={() => router.push(`/events/${event.id}/items/new`)} />
                )}
              </View>
              <View style={styles.embeddedTitle}>
                <Text accessibilityRole="header" numberOfLines={2} style={styles.embeddedName}>
                  {event.name}
                  <Text style={{ color: palette.coral[100] }}>·</Text>
                </Text>
                <Badge label="AGORA" tone="green" />
              </View>
            </>
          ) : (
            <View style={styles.bar}>
              <BackButton onPress={() => router.back()} />
              <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
                {event.name}
              </Text>
              {editable ? (
                <AddItem onPress={() => router.push(`/events/${event.id}/items/new`)} />
              ) : (
                <View style={styles.spacer} />
              )}
            </View>
          )}
          {lines.days.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
            >
              {lines.days.map((day) => {
                const active = day.date === selectedDay
                const isToday = day.date === today
                return (
                  <Pressable
                    key={day.date}
                    onPress={() => jumpTo(day.date)}
                    accessibilityRole="button"
                    accessibilityLabel={`Ir para ${day.heading}`}
                    accessibilityState={{ selected: active }}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text
                      style={[
                        styles.chipWeekday,
                        isToday && styles.chipToday,
                        { color: active ? palette[tone][700] : muted },
                      ]}
                    >
                      {isToday ? 'hoje' : weekday(day.date).replace('.', '')}
                    </Text>
                    <Text
                      style={[styles.chipDay, { color: active ? palette[tone][900] : '#FFFFFF' }]}
                    >
                      {day.heading.split(' ')[1]}
                    </Text>
                  </Pressable>
                )
              })}
            </ScrollView>
          )}
          {!lines.isEmpty && (
            <Text style={[styles.caption, { color: muted }]}>
              Cada hora é a do lugar onde o item acontece
            </Text>
          )}
        </View>

        <View style={styles.body}>
          {offline && (
            <OfflineNotice readAt={offline.readAt} onRetry={offline.retry} error={offline.error} />
          )}
          {orderFailure.message && (
            <Notice message={orderFailure.message} onRetry={orderFailure.retry} />
          )}
          {event.cancelled && <CancelledNotice hasSchedule={!lines.isEmpty} />}
          {lines.isEmpty &&
            (!production && isNotOutYet(event, lines) ? (
              <NoScheduleYet tone={tone} period={event.period} />
            ) : (
              <Text style={[textStyles.body, { color: colors.textMuted }]}>
                Nenhum item ainda.{editable ? ' Toque em + Item para começar.' : ''}
              </Text>
            ))}
          {lines.generalInfo.length > 0 && (
            <View style={styles.day}>
              <Heading label="Informações gerais" tone={tone} />
              <View style={styles.items}>
                {lines.generalInfo.map((line, index) => (
                  <ItemRow
                    key={line.id}
                    line={line}
                    yours={yoursOf(line)}
                    production={production}
                    editable={itemActions(role, event, line.state).edit}
                    onPress={onPressFor(line)}
                    cover={{ from, to, soft: muted }}
                    track={{
                      tone,
                      first: index === 0,
                      last: index === lines.generalInfo.length - 1,
                    }}
                    general
                  />
                ))}
              </View>
            </View>
          )}
          {lines.days.map((day) => {
            const isToday = day.date === today
            const nowAt = isToday ? nowLineIndex(day) : -1
            const rows = day.items.map((line, index) => (
              <ItemRow
                key={line.id}
                line={line}
                yours={yoursOf(line)}
                production={production}
                editable={itemActions(role, event, line.state).edit}
                onPress={onPressFor(line)}
                cover={{ from, to, soft: muted }}
                track={{
                  tone,
                  first: index === 0 && nowAt !== 0,
                  last: index === day.items.length - 1 && nowAt !== day.items.length,
                }}
              />
            ))
            if (nowAt >= 0)
              rows.splice(
                nowAt,
                0,
                <NowLine key="now" tone={tone} timezone={event.period.timezone} />,
              )
            return (
              <View
                key={day.date}
                style={styles.day}
                onLayout={(e) => {
                  const top = e.nativeEvent.layout.y
                  dayTops.current.set(day.date, top)
                  if (isToday && !scrolledToToday.current) {
                    scrolledToToday.current = true
                    scroll.current?.scrollTo({ y: top, animated: false })
                  }
                }}
              >
                <DayHeading day={day} tone={tone} isToday={isToday} />
                <View style={styles.items}>{rows}</View>
              </View>
            )
          })}
        </View>
      </ScrollView>

      {chosen && (
        <ItemActions
          event={event}
          role={role}
          line={chosen}
          viewerId={viewerId}
          orders={orders && editable}
          onClose={() => setChosen(null)}
        />
      )}
      {!production && !embedded && <EventTabBar eventId={event.id} current="timeline" />}
    </View>
  )
}

/** The day the chips start on: today when the Timeline has it, else the first day. */
function initialDay(lines: ScheduleLines, timezone: string): string | null {
  const today = todayIn(timezone, new Date())
  return lines.days.find((day) => day.date === today)?.date ?? lines.days[0]?.date ?? null
}

function Heading({ label, tone }: { label: string; tone: Tone }) {
  const { colors } = useTheme()
  return (
    <Text accessibilityRole="header" style={[styles.dayHeading, { color: colors.text }]}>
      {label}
      <Text style={{ color: palette[tone][500] }}>·</Text>
    </Text>
  )
}

function DayHeading({ day, tone, isToday }: { day: DayLines; tone: Tone; isToday: boolean }) {
  return (
    <View style={styles.dayHeadingRow}>
      <Heading label={day.heading} tone={tone} />
      {isToday && <Badge label="HOJE" tone="green" />}
      {day.outsidePeriod && <Badge label="FORA DO PERÍODO" tone="gold" />}
    </View>
  )
}

/**
 * Where the "agora" line goes among today's items: before the first timed one still ahead, read by
 * the clock of its own zone; after the last when all are behind. Untimed items stay above it.
 */
function nowLineIndex(day: DayLines): number {
  const now = new Date()
  const ahead = day.items.findIndex((line) => isAhead(line, now))
  return ahead === -1 ? day.items.length : ahead
}

/**
 * The "agora" line of today (D-Hoje-Andamento): green, across the Timeline, with its dot; read
 * aloud with the time in the Event's zone.
 */
function NowLine({ tone, timezone }: { tone: Tone; timezone: string }) {
  const theme = useTheme()
  const { colors } = theme
  const green = theme.badge('green').text
  const at = timeIn(timezone, new Date())
  return (
    <View accessible accessibilityLabel={`Agora, ${at}`} style={styles.row}>
      <View
        pointerEvents="none"
        style={[
          styles.track,
          {
            backgroundColor: blend(palette[tone][500], colors.bg, TRACK_STRENGTH),
            top: 0,
            bottom: -TRACK_GAP,
          },
        ]}
      />
      <Text style={[styles.nowLabel, { color: green }]}>agora</Text>
      <View
        style={[
          styles.dot,
          {
            boxShadow: `0 0 0 4px ${colors.bg}`,
            borderColor: palette.green[500],
            backgroundColor: palette.green[500],
          },
        ]}
      />
      <View style={[styles.nowRule, { backgroundColor: palette.green[500] }]} />
    </View>
  )
}

function AddItem({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="+ Item"
      style={styles.add}
    >
      <Text style={styles.addLabel}>+ Item</Text>
    </Pressable>
  )
}

/**
 * One item: its local time (or "a definir"), the dot, and the card with the name, its state's
 * badge and who sees it when a chosen list, and the place, with the viewer's own Fields of people.
 */
function ItemRow({
  line,
  yours,
  production,
  editable,
  onPress,
  cover,
  track,
  general = false,
}: {
  line: ItemLine
  yours: string[]
  /** Who sees every item, and so how many each reaches. */
  production: boolean
  /** Whether the item can be edited, and so who sees it chosen again. */
  editable: boolean
  onPress?: (line: ItemLine) => void
  /** The Event's cover colors, for the featured card. */
  cover: { from: string; to: string; soft: string }
  /** Where the row sits in its block, for the line through the dots. */
  track: { tone: Tone; first: boolean; last: boolean }
  general?: boolean
}) {
  const theme = useTheme()
  const { colors } = theme
  const untimed = line.time === null
  const since = line.since
  const removed = since?.kind === 'removed'
  const changed = since?.kind === 'changed' ? since : null
  // Changed or new since the Last seen: in coral (a Cancelled one stays gray), the struck values beside what is now.
  const marked = !!changed || since?.kind === 'new'
  const coral = theme.badge('coral')
  const cancelled = line.state === 'CANCELLED'
  const stateWas = oldStateMark(line)
  const when = general ? '' : (line.time ?? 'a definir')
  const accent = marked && !cancelled ? palette.coral[500] : palette[track.tone][500]
  const mark = removed ? null : ITEM_STATE_MARKS[line.state]
  const audience = production ? audienceMark(line.item, { canChoose: editable }) : null
  const inSummary = production ? highlightMark(line.item) : null
  // One sits beside the name; more go below it, or they would squeeze it out of the card.
  const badges = [mark, stateWas, audience, inSummary, since?.kind === 'new'].filter(Boolean).length
  // So would one as long as "ESCOLHA QUEM VÊ", in a narrow screen; "SÓ 3 PESSOAS" fits.
  const stacked = badges > 1 || (audience?.badge.length ?? 0) > 'SÓ 3 PESSOAS'.length
  const featured =
    !cancelled &&
    !removed &&
    (line.item.highlight || line.item.fields.some((field) => field.highlight))
  const plain = (value: string): MarkedText => ({ name: null, value, was: null })
  const details = removed
    ? [plain(production ? 'item apagado' : 'você não está mais neste item')]
    : [...line.where, ...(featured ? textHighlights(line.item) : []), ...yours.map(plain)]
  // Over the cover's gradient, the muted text of the light screen would not be read.
  const onCover = featured && { color: cover.soft }
  const label = [
    changed?.time !== undefined && `antes ${changed.time}`,
    when,
    changed?.name !== undefined && `antes ${changed.name}`,
    line.name,
    spokenLine(details),
    since?.kind === 'new' && 'novo',
    mark?.spoken,
    stateWas && `antes ${stateWas.spoken}`,
    audience?.spoken,
    inSummary?.spoken,
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <Pressable
      onPress={onPress && (() => onPress(line))}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={label}
      style={[styles.row, removed && styles.ghost]}
    >
      {!(track.first && track.last) && (
        <View
          testID="timeline-track"
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.track,
            general && styles.trackGeneral,
            // Each row draws from its top (or its dot, when first) down across the gap below it
            // (or to its dot, when last): the pieces only touch, so the line reads as one.
            {
              backgroundColor: blend(accent, colors.bg, TRACK_STRENGTH),
              top: track.first ? '50%' : 0,
              bottom: track.last ? '50%' : -TRACK_GAP,
            },
          ]}
        />
      )}
      {!general &&
        (changed?.time !== undefined ? (
          <View style={styles.timeChanged}>
            <WasText value={changed.time} style={styles.timeWas} />
            <Text style={[untimed ? styles.untimedNow : styles.timeNow, { color: coral.text }]}>
              {when}
            </Text>
          </View>
        ) : (
          <Text
            style={[
              untimed ? styles.untimed : styles.time,
              { color: untimed || cancelled ? colors.textMuted : colors.text },
              removed && styles.struck,
            ]}
          >
            {when}
          </Text>
        ))}
      <View
        style={[
          styles.dot,
          // A halo of the screen's color, so the line never shows inside the circle.
          { boxShadow: `0 0 0 4px ${colors.bg}` },
          // Filled when the item has its time, a bare ring when "a definir"; a featured item's
          // dot is larger, like its card, and a Cancelled one is gray.
          removed
            ? {
                borderWidth: 2,
                borderStyle: 'dashed',
                borderColor: colors.textMuted,
                backgroundColor: colors.bg,
              }
            : cancelled
              ? { borderColor: colors.border, backgroundColor: colors.border }
              : untimed
                ? { borderWidth: 2, borderColor: accent, backgroundColor: colors.bg }
                : { borderColor: accent, backgroundColor: accent },
          featured && styles.dotFeatured,
        ]}
      />
      <View
        style={[
          styles.card,
          removed
            ? { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.textMuted }
            : cancelled
              ? { backgroundColor: colors.divider }
              : featured
                ? [
                    styles.featured,
                    { backgroundImage: `linear-gradient(135deg, ${cover.from}, ${cover.to})` },
                  ]
                : marked
                  ? { backgroundColor: coral.bg }
                  : untimed && !general
                    ? { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border }
                    : { backgroundColor: colors.surface },
        ]}
      >
        {general && changed?.time !== undefined && (
          <WasText value={changed.time} style={[styles.detail, onCover]} />
        )}
        {changed?.name !== undefined && (
          <WasText value={changed.name} style={[styles.detail, onCover]} />
        )}
        <View style={[styles.cardTop, stacked && styles.cardTopStacked]}>
          <Text
            style={[
              styles.itemName,
              { color: cancelled ? colors.textMuted : featured ? '#FFFFFF' : colors.text },
              featured && styles.featuredName,
              (cancelled || removed) && styles.struck,
            ]}
          >
            {line.name}
          </Text>
          {badges > 0 && (
            <View style={styles.badges}>
              {since?.kind === 'new' && <Badge label="NOVO" tone="coral" />}
              {mark && <Badge label={mark.badge} tone={mark.tone} />}
              {stateWas && <Badge label={stateWas.badge} tone="gray" struck />}
              {audience && <Badge label={audience.badge} tone={audience.tone} />}
              {inSummary && <Badge label={inSummary.badge} tone={inSummary.tone} />}
            </View>
          )}
        </View>
        {(details.length > 0 || (untimed && !general)) && (
          <MarkedLine
            parts={details.length > 0 ? details : [plain('horário a confirmar')]}
            color={featured ? cover.soft : colors.textMuted}
            now={featured ? '#FFFFFF' : undefined}
            style={styles.detail}
          />
        )}
      </View>
    </Pressable>
  )
}

/**
 * D-AcoesItem by the item's state (`itemActions`), under its last change ("Alterado por Bruno
 * Reis há 2 h"): in Draft, "Editar", "Publicar" and "Apagar" (with a confirmation); published,
 * "Editar" and "Cancelar item"; Cancelled, only "Descancelar". "Mudar a ordem" goes to the Event's
 * manual order from any item, a Cancelled one too, where there is something to order.
 */
function ItemActions({
  event,
  role,
  line,
  viewerId,
  orders,
  onClose,
}: {
  event: Event
  role: GroupRole
  line: ItemLine
  viewerId: number
  orders: boolean
  onClose: () => void
}) {
  const { colors, badge } = useTheme()
  const router = useRouter()
  const remove = useDeleteItem(event.id)
  const move = useMoveItem(event.id)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const schedule = useSchedule(event.id)
  const [readingAgain, setReadingAgain] = useState(false)
  /** Whom the item reaches, as last told here: compared before publishing. */
  const [told, setTold] = useState(() => reachOf(line.item))
  const open = useRef(true)
  useEffect(() => {
    open.current = true
    return () => {
      open.current = false
    }
  }, [])
  const can = itemActions(role, event, line.state)
  const participants = useParticipants(event.id, { enabled: can.publish })
  const lastChange = lastChangeText(line.item, new Date())
  const emptied = can.edit
    ? emptiedAudienceText(line.item, {
        published: event.state === 'PUBLISHED' && line.state === 'PUBLISHED',
      })
    : null
  const gold = badge('gold')

  const run = async (write: () => Promise<unknown>, fallback: string) => {
    setError(null)
    try {
      await write()
      onClose()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : fallback)
    }
  }
  const moveTo = (to: ItemMove) =>
    run(() => move.mutateAsync({ itemId: line.id, move: to }), 'Não foi possível salvar.')
  /**
   * "Publicar" reads the item again first, as the editor does: with no answer it publishes nothing,
   * and where someone else changed who sees it, it says so and waits for another press.
   */
  const publish = async () => {
    setError(null)
    setReadingAgain(true)
    const read = await schedule.refetch()
    if (!open.current) return
    setReadingAgain(false)
    if (!read.isSuccess) {
      setError((read.error ?? networkError()).message)
      return
    }
    const now = scheduleItems(read.data).find((i) => i.id === line.id)
    const reach = now ? reachOf(now) : null
    if (reach && !sameReach(reach, told)) {
      setTold(reach)
      setError(audienceChangedText(reach, participants.data))
      return
    }
    await moveTo('publish')
  }
  const errorText = error && (
    <Text style={[textStyles.body, { color: badge('red').text }]}>{error}</Text>
  )

  if (confirming) {
    return (
      <ConfirmSheet
        visible
        title={`Apagar ${line.name}?`}
        message="O item sai da programação e não dá para desfazer."
        confirmLabel="Apagar"
        loading={remove.isPending}
        error={error}
        onConfirm={() => run(() => remove.mutateAsync(line.id), 'Não foi possível apagar.')}
        onClose={onClose}
        onBack={() => setConfirming(false)}
      />
    )
  }
  const pending = (to: ItemMove) => move.isPending && move.variables?.move === to
  return (
    <Sheet visible title={line.name} onClose={onClose}>
      <ItemTop line={line} />
      {line.state === 'DRAFT' && <Badge label={DRAFT_BADGE} tone="gold" />}
      {line.state === 'CANCELLED' && <Badge label="CANCELADO" tone="red" />}
      <ItemContent item={line.item} viewerId={viewerId} />
      {lastChange && (
        <Text
          style={[
            textStyles.caption,
            styles.lastChange,
            { color: colors.textMuted, backgroundColor: colors.bg },
          ]}
        >
          {lastChange}
        </Text>
      )}
      {emptied && (
        <Text
          style={[
            textStyles.caption,
            styles.lastChange,
            { color: gold.text, backgroundColor: gold.bg },
          ]}
        >
          {`${emptied} Toque em Editar e escolha de novo quem vê.`}
        </Text>
      )}
      {errorText}
      {can.edit && (
        <Button
          label="Editar"
          variant="row"
          icon={<Icon name="edit" size={20} color={colors.link} />}
          onPress={() => {
            onClose()
            router.push(`/events/${event.id}/items/${line.id}/edit`)
          }}
        />
      )}
      {orders && (
        <Button
          label="Mudar a ordem"
          variant="row"
          icon={<Icon name="order" size={20} color={colors.link} />}
          onPress={() => {
            onClose()
            router.push(`/events/${event.id}/order`)
          }}
        />
      )}
      {can.publish && (
        <Button label="Publicar" loading={readingAgain || pending('publish')} onPress={publish} />
      )}
      {can.cancel && (
        <Button
          label="Cancelar item"
          variant="rowDanger"
          icon={(color) => <Icon name="block" size={20} color={color} />}
          loading={pending('cancel')}
          onPress={() => moveTo('cancel')}
        />
      )}
      {can.uncancel && (
        <Button
          label="Descancelar"
          loading={pending('uncancel')}
          onPress={() => moveTo('uncancel')}
        />
      )}
      {can.delete && (
        <Button
          label="Apagar"
          variant="rowDanger"
          disabled={readingAgain}
          icon={(color) => <Icon name="trash" size={20} color={color} />}
          onPress={() => setConfirming(true)}
        />
      )}
      <Text style={[textStyles.caption, { color: colors.textMuted }]}>
        {line.state === 'DRAFT'
          ? 'Em rascunho, só os Owners veem o item até publicar.'
          : 'Cancelado, o item fica visível com o selo e não muda até descancelar.'}
      </Text>
    </Sheet>
  )
}

/** Under the item's name in its actions: the time, only when it changed, and where it is. */
function ItemTop({ line }: { line: ItemLine }) {
  const { colors } = useTheme()
  const timeWas = line.since?.kind === 'changed' ? line.since.time : undefined
  const time = { name: null, value: line.time ?? 'a definir', was: timeWas ?? null }
  if (timeWas === undefined && line.where.length === 0) return null
  return (
    <View
      accessible
      accessibilityLabel={[timeWas !== undefined && spokenText(time), spokenLine(line.where)]
        .filter(Boolean)
        .join(', ')}
    >
      {timeWas !== undefined && (
        <MarkedLine parts={[time]} color={colors.textMuted} style={textStyles.body} />
      )}
      {line.where.length > 0 && (
        <MarkedLine parts={line.where} color={colors.textMuted} style={textStyles.body} />
      )}
    </View>
  )
}

/**
 * What the item holds, so the Owner sees it before choosing an action: each Field in order, a text
 * one with its value, one of people with their names (and Personal notes, the Owner sees them all).
 * Since the Last seen, as on the item's screen: old names and values struck, who joined and who
 * left, a new Field "NOVO" and the removed ones struck at the end. Long content scrolls inside the
 * sheet; an item with no Fields says so.
 */
function ItemContent({ item, viewerId }: { item: EventItem; viewerId: number }) {
  const { colors, badge } = useTheme()
  const { fields, others, removed } = personalItem(item, viewerId)
  if (item.fields.length + removed.length === 0) {
    return <Text style={[textStyles.body, { color: colors.textMuted }]}>Sem conteúdo ainda.</Text>
  }
  const coral = badge('coral').text
  // `personalItem` sets apart the Fields the viewer is not in: here all keep the item's order.
  const order = new Map(item.fields.map((field, index) => [field.id, index]))
  const shown = [...fields, ...others].sort((a, b) => order.get(a.id)! - order.get(b.id)!)
  return (
    <ScrollView
      style={[styles.content, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.contentInner}
    >
      {shown.map((field) => (
        <View key={field.id} style={styles.field}>
          {field.nameWas !== null && <WasText value={field.nameWas} />}
          <View style={styles.fieldTop}>
            <Text style={[styles.fieldName, { color: colors.textMuted }]}>{field.name}</Text>
            {field.added && <Badge label="NOVO" tone="coral" />}
          </View>
          {field.kind !== 'PEOPLE' ? (
            <>
              {field.was !== null && <WasText value={field.was} />}
              <Text
                selectable
                style={[textStyles.body, { color: field.was !== null ? coral : colors.text }]}
              >
                {field.value}
              </Text>
            </>
          ) : field.people.length === 0 ? (
            <Text style={[textStyles.body, { color: colors.textMuted }]}>Ninguém ainda.</Text>
          ) : (
            field.people.map(({ userId, avatarName: name, note, change }, index) =>
              change === 'left' ? (
                <Text
                  key={`${userId ?? name}-${index}`}
                  accessibilityLabel={`${name}, saiu`}
                  style={[textStyles.body, styles.struck, { color: colors.textMuted }]}
                >
                  {name}
                </Text>
              ) : (
                <Text key={`${userId ?? name}-${index}`} style={textStyles.body}>
                  <Text style={{ color: change === 'joined' ? coral : colors.text }}>{name}</Text>
                  {change === 'joined' && <Text style={{ color: coral }}> · entrou</Text>}
                  {note ? <Text style={{ color: colors.textMuted }}> · {note}</Text> : null}
                </Text>
              ),
            )
          )}
        </View>
      ))}
      {removed.map((field) => (
        <View
          key={field.id}
          accessible
          accessibilityLabel={removedFieldSpoken(field)}
          style={styles.field}
        >
          <Text style={[styles.fieldName, styles.struck, { color: colors.textMuted }]}>
            {field.name}
          </Text>
          {field.value !== '' && (
            <Text style={[textStyles.body, styles.struck, { color: colors.textMuted }]}>
              {field.value}
            </Text>
          )}
        </View>
      ))}
    </ScrollView>
  )
}

/** The space between the rows of a block, which the line crosses. */
const TRACK_GAP = 10
/** How much of the Event's tone the line carries over the screen's color (#C9B6F2 in purple). */
const TRACK_STRENGTH = 0.45

/** A solid color `amount` of the way from `base` to `color` (both `#RRGGBB`). */
function blend(color: string, base: string, amount: number): string {
  const channel = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16)
  return `#${[1, 3, 5]
    .map((at) =>
      Math.round(channel(base, at) + (channel(color, at) - channel(base, at)) * amount)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}

const styles = StyleSheet.create({
  context: { flex: 1, fontFamily: fonts.sans400, fontSize: 14 },
  embeddedTitle: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  embeddedName: {
    flexShrink: 1,
    fontFamily: fonts.sans700,
    fontSize: 28,
    lineHeight: 30,
    color: '#FFFFFF',
  },
  chipToday: { fontFamily: fonts.sans600 },
  nowLabel: { width: 52, fontFamily: fonts.sans700, fontSize: 12 },
  nowRule: { flex: 1, height: 2, borderRadius: 1 },
  content: { maxHeight: 280, borderRadius: 14 },
  contentInner: { padding: 12, gap: 12 },
  field: { gap: 2 },
  fieldTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fieldName: { fontFamily: fonts.sans600, fontSize: 12, textTransform: 'uppercase' },
  screen: { flex: 1 },
  padded: { padding: 20, paddingTop: 80 },
  scroll: { paddingBottom: 40 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 14,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fonts.sans600,
    fontSize: 17,
    color: '#FFFFFF',
  },
  add: {
    height: spacing.touchTarget,
    paddingHorizontal: 14,
    borderRadius: spacing.touchTarget / 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
  },
  addLabel: { fontFamily: fonts.sans600, fontSize: 14, color: '#FFFFFF' },
  spacer: { width: spacing.touchTarget, height: spacing.touchTarget },
  chips: { flexGrow: 1, gap: 10 },
  chip: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 64,
    height: 62,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: '#FFFFFF' },
  chipWeekday: { fontFamily: fonts.sans400, fontSize: 13 },
  chipDay: { fontFamily: fonts.sans700, fontSize: 22, lineHeight: 24, color: '#FFFFFF' },
  caption: { fontFamily: fonts.sans400, fontSize: 13, textAlign: 'center' },
  body: { paddingHorizontal: 20, paddingTop: 16, gap: 18 },
  day: { gap: 10 },
  items: { gap: TRACK_GAP },
  // Behind the dots: 52 (time) + 10 (gap) + 6 (half a dot) - 1 (half the line) from the left.
  track: {
    position: 'absolute',
    left: 67,
    width: 2,
  },
  trackGeneral: { left: 5 },
  dayHeadingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dayHeading: { fontFamily: fonts.sans700, fontSize: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: spacing.touchTarget },
  time: { width: 52, fontFamily: fonts.sans700, fontSize: 15 },
  timeChanged: { width: 52 },
  timeWas: { fontFamily: fonts.sans400, fontSize: 12 },
  timeNow: { fontFamily: fonts.sans700, fontSize: 15 },
  untimedNow: { fontFamily: fonts.sans600, fontSize: 12 },
  ghost: { opacity: 0.6 },
  untimed: { width: 52, fontFamily: fonts.sans600, fontSize: 12 },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2.5 },
  // 4px larger, its center kept on the line by taking back the extra width on each side.
  dotFeatured: { width: 16, height: 16, borderRadius: 8, marginHorizontal: -2 },
  card: { flex: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTopStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 4 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  lastChange: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, overflow: 'hidden' },
  featured: { minHeight: 110, borderRadius: 18, paddingVertical: 12, justifyContent: 'flex-end' },
  featuredName: { fontSize: 20, fontFamily: fonts.sans700 },
  itemName: { flexShrink: 1, fontFamily: fonts.sans600, fontSize: 15 },
  struck: { textDecorationLine: 'line-through' },
  detail: { fontFamily: fonts.sans400, fontSize: 12 },
})
