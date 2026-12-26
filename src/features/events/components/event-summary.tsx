import { useRouter } from 'expo-router'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'

import { Badge, ErrorState, Icon, ListSkeleton, QueryNotice } from '@/shared/components/ui'
import { loadErrorMessage } from '@/shared/lib/api-error'
import { autoTone } from '@/shared/domain/auto-tone'
import { dayAndMonth, longDate, periodLabel, weekday } from '@/shared/domain/local-dates'
import { groupNameIn } from '@/shared/domain/group-role'
import { timezoneCity } from '@/shared/domain/timezones'
import { useSession } from '@/shared/session'
import { fonts, palette, spacing, textStyles, useTheme } from '@/shared/theme'

import type { Event } from '../api'
import { showsAsFinished } from '../finished-event'
import { usePullRefresh } from '../hooks/use-pull-refresh'
import { useSchedule } from '../hooks/use-schedule'
import { illustrationOf } from '../illustration'
import { oldStateMark } from '../item-state'
import { summaryCards, type SummaryCard } from '../personal-schedule'
import { assembleSchedule, isNotOutYet, scheduleItems } from '../schedule-lines'
import { changeCount, changesLabel, eventSince, spokenLine, spokenText } from '../since-last-seen'
import { CancelledNotice } from './cancelled-notice'
import { EventCover } from './event-cover'
import { EventName } from './event-name'
import { MarkedLine } from './marked-line'
import { NoScheduleYet } from './no-schedule-yet'
import { WasText } from './was-text'
import { EVENT_TAB_BAR_SPACE, EventTabBar } from './event-tab-bar'

/**
 * The Event for who goes (D-Resumo, stories 24, 26, 27): the cover in its color, with the Group's
 * name and the Event's illustration; the card with "VOCÊ VAI", the name, where in its timezone
 * ("horário de Manaus") and the period; then the Summary, a card per item with a Field in
 * Highlight showing only those, the Fields of people as the viewer's own ("Seu quarto: 101"). A
 * card opens its item. The Event's bar below. Since the Last seen (stories 18, 25, 32, 33): how
 * many changes ("3 MUDANÇAS"), where and when seen last struck beside what is now, and on each
 * card the old time struck or "NOVO". Cancelled, a notice says it will not happen (story 48).
 * With no items for them, it says the schedule is not out yet (D-TimelineVazia, story 49). Once a
 * Finished event, "ENCERRADO" beside "VOCÊ VAI"; Cancelled, it never happened: only "CANCELADO".
 */
export function EventSummaryScreen({ event, viewerId }: { event: Event; viewerId: number }) {
  const theme = useTheme()
  const { colors } = theme
  const router = useRouter()
  const groupName = useSession((state) => groupNameIn(state.session?.user, event.groupId))
  const schedule = useSchedule(event.id)
  const refresh = usePullRefresh(event.id)
  const tone = autoTone(event.id)
  const cards = schedule.data && summaryCards(schedule.data, event.period, viewerId)
  const hasItems = !!schedule.data && scheduleItems(schedule.data).length > 0
  const changes = schedule.data ? changeCount(schedule.data, event) : 0
  const was = eventSince(event, schedule.data)
  const { period } = event
  const oneDay = period.startDate === period.endDate
  const finished = showsAsFinished(event)
  const notOutYet =
    !!schedule.data &&
    isNotOutYet(event, assembleSchedule(schedule.data, period, { withRemoved: true }))
  const moved = Object.keys(was).length > 0

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: EVENT_TAB_BAR_SPACE }}
        refreshControl={
          <RefreshControl
            refreshing={refresh.refreshing}
            onRefresh={refresh.onRefresh}
            tintColor={colors.action}
          />
        }
      >
        <EventCover
          tone={tone}
          height={156}
          cancelled={event.cancelled}
          illustration={
            notOutYet ? undefined : { name: illustrationOf(event.name), board: 'summary' }
          }
        >
          {groupName && (
            <Text numberOfLines={1} style={[styles.groupName, { color: palette[tone][100] }]}>
              {groupName}
            </Text>
          )}
        </EventCover>

        <View style={styles.body}>
          <View
            style={[
              styles.card,
              notOutYet && styles.cardNotOutYet,
              {
                backgroundColor: colors.surface,
                boxShadow: `0 18px 32px -18px ${palette[tone][900]}80`,
              },
            ]}
          >
            <View style={styles.badges}>
              {event.cancelled ? (
                <Badge label="CANCELADO" tone="red" />
              ) : (
                <Badge label="VOCÊ VAI" tone="green" />
              )}
              {finished && <Badge label="ENCERRADO" tone="gray" />}
              {changes > 0 && <Badge label={changesLabel(changes)} tone="coral" />}
            </View>
            <EventName event={event} size={28} />
            {notOutYet && !moved ? (
              <Text style={[styles.where, { color: theme.badge(tone).text }]}>
                {`${event.place} · ${oneDay ? longDate(period.startDate) : periodLabel(period)}`}
              </Text>
            ) : (
              <View style={[styles.facts, { borderColor: colors.divider }]}>
                <Fact
                  tone={tone}
                  icon="place"
                  title={event.place}
                  was={was.place}
                  detail={`horário de ${timezoneCity(period.timezone)}`}
                  detailWas={was.timezone && `horário de ${timezoneCity(was.timezone)}`}
                />
                <Fact
                  tone={tone}
                  icon="calendar"
                  title={periodLabel(period)}
                  was={was.period}
                  detail={
                    oneDay
                      ? weekday(period.startDate)
                      : `${weekday(period.startDate)} a ${weekday(period.endDate)}`
                  }
                />
              </View>
            )}
          </View>

          {event.cancelled && <CancelledNotice hasSchedule={hasItems} />}
          <QueryNotice query={schedule} />
          {schedule.error && !schedule.data ? (
            <ErrorState
              message={loadErrorMessage(schedule.error)}
              onRetry={() => schedule.refetch()}
            />
          ) : !cards ? (
            <ListSkeleton />
          ) : notOutYet ? (
            <NoScheduleYet tone={tone} period={period} />
          ) : event.cancelled && !hasItems ? null : cards.length === 0 ? (
            <Text style={[textStyles.body, { color: colors.textMuted }]}>
              Nada no Resumo por enquanto. A programação inteira está na Timeline.
            </Text>
          ) : (
            cards.map((card) => (
              <SummaryCardRow
                key={card.line.id}
                card={card}
                tone={tone}
                onPress={() => router.push(`/events/${event.id}/items/${card.line.id}`)}
              />
            ))
          )}
        </View>
      </ScrollView>
      <EventTabBar eventId={event.id} current="summary" />
    </View>
  )
}

function Fact({
  tone,
  icon,
  title,
  was,
  detail,
  detailWas,
}: {
  tone: ReturnType<typeof autoTone>
  icon: 'place' | 'calendar'
  title: string
  /** What the person saw last, struck beside the title (story 25). */
  was?: string
  detail: string
  /** The same, over the detail. */
  detailWas?: string
}) {
  const theme = useTheme()
  const badge = theme.badge(tone)
  return (
    <View style={styles.fact}>
      <View style={[styles.factIcon, { backgroundColor: badge.bg }]}>
        <Icon name={icon} color={badge.text} size={18} />
      </View>
      <View style={styles.factText}>
        {was !== undefined && <WasText value={was} />}
        <Text
          style={[
            styles.factTitle,
            { color: was !== undefined ? theme.badge('coral').text : theme.colors.text },
          ]}
        >
          {title}
        </Text>
        {detailWas !== undefined && <WasText value={detailWas} />}
        <Text
          style={[
            textStyles.caption,
            {
              color: detailWas !== undefined ? theme.badge('coral').text : theme.colors.textMuted,
            },
          ]}
        >
          {detail}
        </Text>
      </View>
    </View>
  )
}

/**
 * A card of the Summary: always the header (the day and the local time or "INFO", the name and
 * the place), then only the Highlights; an item in Highlight with none shows the header alone.
 * Opens its item, where it has `onPress`; on a background other than the screen's, `muted` draws
 * it in the screen's color (the next Event's card in "Agora").
 */
export function SummaryCardRow({
  card,
  tone,
  onPress,
  muted = false,
}: {
  card: SummaryCard
  tone: ReturnType<typeof autoTone>
  onPress?: () => void
  muted?: boolean
}) {
  const theme = useTheme()
  const { colors } = theme
  const { line, date } = card
  const cancelled = line.state === 'CANCELLED'
  const changed = line.since?.kind === 'changed' ? line.since : null
  const isNew = line.since?.kind === 'new'
  const stateWas = oldStateMark(line)
  const day = date ? String(Number(dayAndMonth(date).day)) : null
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={[
        day ? `dia ${day}` : 'Informações gerais',
        changed?.time !== undefined && `antes ${changed.time}`,
        line.time,
        changed?.name !== undefined && `antes ${changed.name}`,
        line.name,
        isNew && 'novo',
        spokenLine(line.where),
        ...card.highlights.map(spokenText),
        cancelled ? 'cancelado' : null,
        stateWas && `antes ${stateWas.spoken}`,
      ]
        .filter(Boolean)
        .join(', ')}
      style={[
        styles.summaryCard,
        { backgroundColor: cancelled ? colors.divider : muted ? colors.bg : colors.surface },
      ]}
    >
      <View style={styles.when}>
        {day ? (
          <>
            <Text style={[styles.day, { color: palette[tone][700] }]}>{day}</Text>
            {changed?.time !== undefined && <WasText value={changed.time} style={styles.time} />}
            <Text
              style={[
                styles.time,
                {
                  color: changed?.time !== undefined ? theme.badge('coral').text : colors.textMuted,
                },
              ]}
            >
              {line.time ?? 'a definir'}
            </Text>
          </>
        ) : (
          <>
            <Text style={[styles.info, { color: colors.textMuted }]}>INFO</Text>
            {changed?.time !== undefined && <WasText value={changed.time} style={styles.time} />}
          </>
        )}
      </View>
      <View style={styles.cardText}>
        {changed?.name !== undefined && <WasText value={changed.name} style={styles.detail} />}
        <View style={styles.cardTop}>
          <Text
            style={[styles.itemName, { color: colors.text }, cancelled && styles.struck]}
            numberOfLines={2}
          >
            {line.name}
          </Text>
          {cancelled && <Badge label="CANCELADO" tone="red" />}
          {isNew && <Badge label="NOVO" tone="coral" />}
          {stateWas && <Badge label={stateWas.badge} tone="gray" struck />}
        </View>
        {line.where.length > 0 && (
          <MarkedLine parts={line.where} color={colors.textMuted} style={styles.detail} />
        )}
        {card.highlights.length > 0 && (
          <MarkedLine parts={card.highlights} color={colors.text} style={styles.highlights} />
        )}
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  groupName: { flexShrink: 1, fontFamily: fonts.sans400, fontSize: 13 },
  body: { marginTop: -72, paddingHorizontal: 16, gap: 10 },
  card: { borderRadius: 24, padding: 16, gap: 12, marginBottom: 6 },
  cardNotOutYet: { gap: 10 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  struck: { textDecorationLine: 'line-through' },
  where: { fontFamily: fonts.sans600, fontSize: 14 },
  facts: { borderTopWidth: 1, paddingTop: 12, flexDirection: 'row', gap: 8 },
  fact: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  factIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  factText: { flex: 1 },
  factTitle: { fontFamily: fonts.sans600, fontSize: 14 },
  summaryCard: {
    minHeight: spacing.touchTarget,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  when: { width: 44, alignItems: 'center' },
  day: { fontFamily: fonts.sans700, fontSize: 17, lineHeight: 18 },
  time: { fontFamily: fonts.sans600, fontSize: 11 },
  info: { fontFamily: fonts.sans700, fontSize: 11 },
  cardText: { flex: 1, gap: 2 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  itemName: { flexShrink: 1, fontFamily: fonts.sans600, fontSize: 15 },
  detail: { fontFamily: fonts.sans400, fontSize: 13 },
  highlights: { fontFamily: fonts.sans400, fontSize: 13 },
})
