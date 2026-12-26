import { useRouter } from 'expo-router'
import { useState, type ReactNode } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'

import {
  Badge,
  Button,
  ErrorState,
  GroupHeader,
  Icon,
  QueryNotice,
  TimelineSkeleton,
} from '@/shared/components/ui'
import { loadErrorMessage } from '@/shared/lib/api-error'
import { autoTone } from '@/shared/domain/auto-tone'
import { periodLabel, todayIn, weekday, type LocalTime } from '@/shared/domain/local-dates'
import { plural } from '@/shared/domain/plural'
import { useSession } from '@/shared/session'
import { fonts, palette, spacing, textStyles, useTheme } from '@/shared/theme'

import type { Event } from '../api'
import { useGroupEvents } from '../hooks/use-group-events'
import { useFirstItems } from '../hooks/use-first-items'
import { useParticipationLookups } from '../hooks/use-participation-lookups'
import { useSchedule } from '../hooks/use-schedule'
import { illustrationOf } from '../illustration'
import { eventDay, nowView, startsIn } from '../now-view'
import { itemsForYou, nextItemFor, summaryCards } from '../personal-schedule'
import { assembleSchedule, isNotOutYet } from '../schedule-lines'
import { CoverIllustration } from './event-cover'
import { SummaryCardRow } from './event-summary'
import { TimelineScreen } from './timeline-screen'

/** The next Event's card shows this many Highlights under the General info. */
const HIGHLIGHTS = 3

type Props = {
  groupId: number
  /** Whether "Agora" is the tab chosen: the tabs stay mounted, and leaving it leaves the Event. */
  selected?: boolean
}

/**
 * "Agora" (PROJ-231, D-Hoje): what is happening, or will, in the Events the person goes to. One
 * Event happening today opens its Timeline in the tab; more are cards, by start date; with none,
 * the next one in a card that opens its Summary in place; with none at all, a line saying so. The
 * Events the Group's list leaves open (`isParticipant: null`, an events-api older than PROJ-265)
 * are read one by one first; an Event starting today is read too, to know whether its first item
 * has come. The day turning changes the scene on the next read.
 */
export function NowScreen({ groupId, selected = true }: Props) {
  const { colors } = useTheme()
  const events = useGroupEvents(groupId)
  const now = new Date()
  const viewerId = useSession((state) => state.session?.user.id)
  const lookups = useParticipationLookups(events.data, now)
  const starts = useFirstItems(lookups.known, viewerId, now)
  const view =
    lookups.known && starts.firstItems ? nowView(lookups.known, now, starts.firstItems) : null

  if (view?.kind === 'happening' && view.events.length === 1) {
    return <TimelineScreen eventId={view.events[0].id} embedded visited={selected} />
  }

  const refresh = () => Promise.all([events.refetch(), lookups.refetch(), starts.refetch()])

  return (
    <Frame onRefresh={refresh}>
      <QueryNotice query={events} />
      {view?.kind === 'happening' ? (
        <>
          <Text style={[styles.section, { color: colors.textMuted }]}>
            {`EM ANDAMENTO · ${view.events.length} EVENTS`}
          </Text>
          {view.events.map((event) => (
            <HappeningCard key={event.id} event={event} />
          ))}
        </>
      ) : view?.kind === 'next' ? (
        <NextCard event={view.event} startsAt={view.startsAt} />
      ) : view?.kind === 'none' ? (
        <Empty />
      ) : events.error && !events.data ? (
        <ErrorState message={loadErrorMessage(events.error)} onRetry={() => events.refetch()} />
      ) : (
        <TimelineSkeleton />
      )}
    </Frame>
  )
}

/** The Group's header with only "Agora·", above the scene, which pulls to refresh. */
function Frame({
  onRefresh,
  children,
}: {
  onRefresh: () => Promise<unknown>
  children: ReactNode
}) {
  const { colors } = useTheme()
  const [pulling, setPulling] = useState(false)
  const refresh = async () => {
    setPulling(true)
    try {
      await onRefresh()
    } finally {
      setPulling(false)
    }
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <GroupHeader>
        <Text accessibilityRole="header" style={styles.title}>
          Agora
          <Text style={{ color: palette.coral[100] }}>·</Text>
        </Text>
      </GroupHeader>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.body}
        refreshControl={
          <RefreshControl refreshing={pulling} onRefresh={refresh} tintColor={colors.action} />
        }
      >
        {children}
      </ScrollView>
    </View>
  )
}

/** A card's cover (D-Hoje-Vários, D-Hoje-Próximo): the Event's gradient, a badge and its name. */
function Cover({ event, badge }: { event: Event; badge: 'AGORA' | 'VOCÊ VAI' }) {
  const theme = useTheme()
  const [from, to] = theme.cover(autoTone(event.id))
  return (
    <View style={[styles.cover, { backgroundImage: `linear-gradient(135deg, ${from}, ${to})` }]}>
      <CoverIllustration name={illustrationOf(event.name)} board="featured" />
      <View style={styles.coverBadge}>
        <Badge label={badge} tone="green" />
      </View>
      <Text numberOfLines={2} style={styles.coverName}>
        {event.name}
      </Text>
    </View>
  )
}

function useCardStyle(event: Event) {
  const { colors } = useTheme()
  return [
    styles.card,
    {
      backgroundColor: colors.surface,
      boxShadow: `0 16px 30px -18px ${palette[autoTone(event.id)][900]}80`,
    },
  ]
}

/**
 * An Event happening today among others (D-Hoje-Vários): "AGORA", the place, "dia 2 de 3 · 9 itens
 * para você" and the next item for the person. Opens its Timeline, on today.
 */
function HappeningCard({ event }: { event: Event }) {
  const theme = useTheme()
  const { colors } = theme
  const router = useRouter()
  const viewerId = useSession((state) => state.session?.user.id)
  const schedule = useSchedule(event.id)
  const now = new Date()
  const { day, days } = eventDay(event, now)
  const forYou = schedule.data && viewerId ? itemsForYou(schedule.data, viewerId) : 0
  const next =
    schedule.data && viewerId ? nextItemFor(schedule.data, event.period, viewerId, now) : null
  const meta = [
    `dia ${day} de ${days}`,
    forYou > 0 && plural(forYou, 'item para você', 'itens para você'),
  ]
    .filter(Boolean)
    .join(' · ')
  // A later day's item says which: "Voo de volta · dom. 09:00".
  const nextDate = next?.item.when?.date
  const nextText =
    next &&
    `${next.name} · ${nextDate && nextDate !== todayIn(event.period.timezone, now) ? `${weekday(nextDate)} ` : ''}${next.time}`
  const cardStyle = useCardStyle(event)

  return (
    <Pressable
      onPress={() => router.push(`/events/${event.id}/timeline`)}
      accessibilityRole="button"
      accessibilityLabel={[
        event.name,
        'agora',
        event.place,
        meta,
        nextText && `próximo: ${nextText}`,
      ]
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }) => [cardStyle, pressed && styles.pressed]}
    >
      <Cover event={event} badge="AGORA" />
      <View style={styles.cardBody}>
        <View style={styles.cardText}>
          <Text style={[styles.place, { color: theme.badge(autoTone(event.id)).text }]}>
            {event.place}
          </Text>
          <Text style={[styles.meta, { color: colors.textMuted }]}>{meta}</Text>
          {nextText && (
            <Text style={[styles.next, { color: colors.text }]}>
              <Text style={{ color: colors.textMuted }}>Próximo: </Text>
              <Text style={styles.nextName}>{nextText}</Text>
            </Text>
          )}
        </View>
        <View style={[styles.chevron, { backgroundColor: theme.badge('blue').bg }]}>
          <Icon name="chevronRight" color={colors.action} size={18} strokeWidth={2} />
        </View>
      </View>
    </Pressable>
  )
}

/**
 * The next Event the person goes to (D-Hoje-Próximo): "VOCÊ VAI" and when it starts. Opens
 * collapsed; a touch unfolds its Summary in the card (the General info and the first Highlights),
 * and "Abrir Event" is the one way out.
 */
function NextCard({ event, startsAt }: { event: Event; startsAt: LocalTime | null }) {
  const theme = useTheme()
  const { colors } = theme
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const tone = autoTone(event.id)
  const when = startsIn(event, new Date(), startsAt)
  const period = `${periodLabel(event.period)} · ${event.place}`
  const cardStyle = useCardStyle(event)

  return (
    <>
      <Text style={[styles.section, { color: colors.textMuted }]}>SEU PRÓXIMO EVENT</Text>
      <View style={cardStyle}>
        <Pressable
          onPress={() => setOpen(!open)}
          accessibilityRole="button"
          accessibilityLabel={`${event.name}, você vai, ${when}, ${period}`}
          accessibilityHint={open ? 'Recolhe o Resumo' : 'Mostra o Resumo'}
          accessibilityState={{ expanded: open }}
        >
          <Cover event={event} badge="VOCÊ VAI" />
          <View style={styles.cardBody}>
            <View style={styles.cardText}>
              <Text style={[styles.startsIn, { color: theme.badge(tone).text }]}>{when}</Text>
              <Text style={[styles.period, { color: colors.textMuted }]}>{period}</Text>
            </View>
            <View style={[styles.toggle, { backgroundColor: theme.badge('blue').bg }]}>
              <Icon
                name={open ? 'chevronUp' : 'chevronDown'}
                color={colors.action}
                size={20}
                strokeWidth={2}
              />
            </View>
          </View>
        </Pressable>
        {open && <NextSummary event={event} onOpen={() => router.push(`/events/${event.id}`)} />}
      </View>
      {!open && (
        <Text style={[styles.hint, { color: colors.textMuted }]}>
          Toque no cartão para ver o Resumo sem sair do Agora.
        </Text>
      )}
    </>
  )
}

function NextSummary({ event, onOpen }: { event: Event; onOpen: () => void }) {
  const { colors } = useTheme()
  const viewerId = useSession((state) => state.session?.user.id)
  const schedule = useSchedule(event.id)
  const all = schedule.data && viewerId ? summaryCards(schedule.data, event.period, viewerId) : null
  const notOutYet =
    !!schedule.data &&
    isNotOutYet(event, assembleSchedule(schedule.data, event.period, { withRemoved: true }))
  const cards = all && [
    ...all.filter((card) => card.date === null),
    ...all.filter((card) => card.date !== null).slice(0, HIGHLIGHTS),
  ]

  return (
    <View style={styles.summary}>
      <Text style={[styles.summaryTitle, { color: colors.textMuted, borderColor: colors.divider }]}>
        RESUMO DO EVENT
      </Text>
      {cards?.map((card) => (
        <SummaryCardRow key={card.line.id} card={card} tone={autoTone(event.id)} muted />
      ))}
      {cards?.length === 0 && (
        <Text style={[textStyles.caption, { color: colors.textMuted }]}>
          {notOutYet ? 'A programação ainda não saiu.' : 'Nada no Resumo por enquanto.'}
        </Text>
      )}
      <View style={styles.open}>
        <Button label="Abrir Event" onPress={onOpen} />
      </View>
    </View>
  )
}

/** D-Hoje-Vazio: no Event in progress nor ahead, the same for every role. */
function Empty() {
  const theme = useTheme()
  const { colors } = theme
  const router = useRouter()
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: theme.badge('blue').bg }]}>
        <Icon name="calendar" color={colors.action} size={38} strokeWidth={1.6} />
      </View>
      <Text style={[styles.emptyText, { color: colors.text }]}>
        Você não tem nenhum Event em andamento nem marcado.
      </Text>
      <Button label="Ver meus Events" onPress={() => router.navigate('/')} />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  title: { ...textStyles.display, color: '#FFFFFF' },
  body: { padding: 20, paddingTop: 18, gap: 14, paddingBottom: spacing.tabBarClearance },
  section: { fontFamily: fonts.sans700, fontSize: 13, letterSpacing: 0.5 },
  pressed: { opacity: 0.75 },
  card: { borderRadius: 22, overflow: 'hidden' },
  cover: { height: 112, padding: 12, justifyContent: 'space-between' },
  coverBadge: { flexDirection: 'row' },
  coverName: { fontFamily: fonts.sans700, fontSize: 22, lineHeight: 26, color: '#FFFFFF' },
  cardBody: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  cardText: { flex: 1, gap: 2 },
  place: { fontFamily: fonts.sans600, fontSize: 14 },
  meta: { fontFamily: fonts.sans400, fontSize: 12 },
  next: { fontFamily: fonts.sans400, fontSize: 13, marginTop: 4 },
  nextName: { fontFamily: fonts.sans600 },
  chevron: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startsIn: { fontFamily: fonts.sans700, fontSize: 18 },
  period: { fontFamily: fonts.sans400, fontSize: 13 },
  toggle: {
    width: spacing.touchTarget,
    height: spacing.touchTarget,
    borderRadius: spacing.touchTarget / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: { fontFamily: fonts.sans400, fontSize: 13, textAlign: 'center' },
  summary: { paddingHorizontal: 14, paddingBottom: 16, gap: 8 },
  summaryTitle: {
    borderTopWidth: 1,
    paddingTop: 12,
    fontFamily: fonts.sans700,
    fontSize: 13,
    letterSpacing: 0.5,
  },
  open: { marginTop: 6 },
  empty: { marginTop: 46, marginHorizontal: 12, alignItems: 'center', gap: 14 },
  emptyIcon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    marginTop: 6,
    fontFamily: fonts.sans600,
    fontSize: 20,
    lineHeight: 26,
    textAlign: 'center',
    maxWidth: 290,
  },
})
