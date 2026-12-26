import { useRouter } from 'expo-router'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'

import {
  Avatar,
  Badge,
  ErrorState,
  Icon,
  ListSkeleton,
  OfflineNotice,
} from '@/shared/components/ui'
import { autoTone } from '@/shared/domain/auto-tone'
import { firstName } from '@/shared/domain/initials'
import { longDate, periodDays, periodLabel } from '@/shared/domain/local-dates'
import { plural } from '@/shared/domain/plural'
import { timezoneCity } from '@/shared/domain/timezones'
import { loadErrorMessage } from '@/shared/lib/api-error'
import { fonts, palette, spacing, textStyles, useTheme } from '@/shared/theme'

import type { Event } from '../api'
import { showsAsFinished } from '../finished-event'
import { useEvent } from '../hooks/use-event'
import { participantsAvailable, useParticipants } from '../hooks/use-participants'
import { usePullRefresh } from '../hooks/use-pull-refresh'
import { useSchedule } from '../hooks/use-schedule'
import { lastRead } from '../last-read'
import { participantsWords } from '../participants-list'
import { eventSince } from '../since-last-seen'
import { CancelledNotice } from './cancelled-notice'
import { EventCover } from './event-cover'
import { EventName } from './event-name'
import { WasText } from './was-text'

/** "Quem vai" shows this many people before "+ N". */
const PEOPLE = 4

/**
 * The Event for a Viewer who is not a Participant (D-NaoVai, story 46): where and when, why there
 * is no schedule here, and who goes. No Summary, Timeline nor Event's bar. Cancelled, "CANCELADO"
 * and that it will not happen take the place of "VOCÊ NÃO VAI" and the explanation. A Finished
 * event adds "ENCERRADO" to it, and who went is "Participants", not "Quem vai". Where and when
 * changed since the Last seen are struck over the current ones, in coral (PROJ-202).
 */
export function NotGoingScreen({ event }: { event: Event }) {
  const { colors } = useTheme()
  const refresh = usePullRefresh(event.id)
  const participants = useParticipants(event.id, { enabled: participantsAvailable() })
  const offline = lastRead([useEvent(event.id), participants])
  const tone = autoTone(event.id)
  const { period } = event
  const days = periodDays(period)
  const finished = showsAsFinished(event)
  const was = eventSince(event, useSchedule(event.id).data)

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refresh.refreshing}
            onRefresh={refresh.onRefresh}
            tintColor={colors.action}
          />
        }
      >
        <EventCover tone={tone} height={156} cancelled={event.cancelled} />
        <View
          style={[
            styles.card,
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
              <Badge label="VOCÊ NÃO VAI" tone="gray" />
            )}
            {finished && <Badge label="ENCERRADO" tone="gray" />}
          </View>
          <EventName event={event} size={28} />
          <View style={[styles.facts, { borderColor: colors.divider }]}>
            <Fact
              title={event.place}
              was={was.place}
              detail={`horário de ${timezoneCity(period.timezone)}`}
              detailWas={was.timezone && `horário de ${timezoneCity(was.timezone)}`}
            />
            <Fact
              title={days === 1 ? longDate(period.startDate) : periodLabel(period)}
              was={was.period}
              detail={days === 1 ? 'um dia' : `${days} dias`}
            />
          </View>
        </View>

        <View style={styles.body}>
          {offline && (
            <OfflineNotice readAt={offline.readAt} onRetry={offline.retry} error={offline.error} />
          )}
          {event.cancelled ? (
            <CancelledNotice hasSchedule={false} />
          ) : (
            <WhyNoSchedule finished={finished} />
          )}
          {participantsAvailable() && (
            <WhoGoes eventId={event.id} finished={finished} participants={participants} />
          )}
        </View>
      </ScrollView>
    </View>
  )
}

function Fact({
  title,
  was,
  detail,
  detailWas,
}: {
  title: string
  /** What the person saw last, struck over the title. */
  was?: string
  detail: string
  /** The same, over the detail. */
  detailWas?: string
}) {
  const { colors, badge } = useTheme()
  const now = (changed: boolean, color: string) => (changed ? badge('coral').text : color)
  return (
    <View style={styles.fact}>
      {was !== undefined && <WasText value={was} />}
      <Text style={[styles.factTitle, { color: now(was !== undefined, colors.text) }]}>
        {title}
      </Text>
      {detailWas !== undefined && <WasText value={detailWas} />}
      <Text style={[styles.factDetail, { color: now(detailWas !== undefined, colors.textMuted) }]}>
        {detail}
      </Text>
    </View>
  )
}

/** A Finished event has no more to settle with the production. */
function WhyNoSchedule({ finished }: { finished: boolean }) {
  const { colors } = useTheme()
  return (
    <View style={[styles.why, { backgroundColor: colors.surface }]}>
      <View style={[styles.whyIcon, { backgroundColor: colors.divider }]}>
        <Icon name="lock" color={colors.textMuted} size={20} />
      </View>
      <Text style={[styles.whyText, { color: colors.textMuted }]}>
        {finished
          ? 'Você não estava entre os Participants, então a programação deste Event não aparece para você.'
          : 'Você não está entre os Participants, então a programação deste Event não aparece para você. Se vai, fale com a produção.'}
      </Text>
    </View>
  )
}

/** The first people who go and "+ N"; the whole card opens the full list (story 47). */
function WhoGoes({
  eventId,
  finished,
  participants,
}: {
  eventId: number
  finished: boolean
  participants: ReturnType<typeof useParticipants>
}) {
  const { colors } = useTheme()
  const router = useRouter()
  const people = participants.data

  if (!people) {
    return participants.error ? (
      <ErrorState
        message={loadErrorMessage(participants.error)}
        onRetry={() => participants.refetch()}
      />
    ) : (
      <ListSkeleton />
    )
  }
  const shown = people.slice(0, PEOPLE)
  const more = people.length - shown.length
  const count = plural(people.length, 'Participant', 'Participants')
  const title = participantsWords(finished).title

  return (
    <Pressable
      onPress={() => router.push(`/events/${eventId}/participants`)}
      accessibilityRole="button"
      accessibilityLabel={[
        title,
        count,
        ...shown.map((person) => person.name),
        more > 0 && `e mais ${more}`,
      ]
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }) => [
        styles.who,
        { backgroundColor: colors.surface },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.whoHeader}>
        <Text style={[styles.whoTitle, { color: colors.text }]}>{title}</Text>
        <Text style={[textStyles.caption, { color: colors.textMuted }]}>{count}</Text>
      </View>
      {shown.length > 0 && (
        <View style={styles.people}>
          {shown.map((person) => (
            <View key={person.userId} style={[styles.person, { backgroundColor: colors.bg }]}>
              <Avatar
                name={person.name}
                size={24}
                background={palette[autoTone(person.userId)][100]}
                color={palette.gray[900]}
              />
              <Text style={[textStyles.caption, { color: colors.text }]}>
                {firstName(person.name)}
              </Text>
            </View>
          ))}
          {more > 0 && (
            <Text style={[textStyles.caption, styles.more, { color: colors.textMuted }]}>
              {`+ ${more}`}
            </Text>
          )}
        </View>
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingBottom: 32 },
  card: { marginTop: -72, marginHorizontal: 16, borderRadius: 24, padding: 16, gap: 12 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  facts: { borderTopWidth: 1, paddingTop: 12, flexDirection: 'row', gap: 8 },
  fact: { flex: 1 },
  factTitle: { fontFamily: fonts.sans600, fontSize: 14 },
  factDetail: { fontFamily: fonts.sans400, fontSize: 12 },
  body: { paddingTop: 16, paddingHorizontal: 20, gap: 12 },
  why: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 14, borderRadius: 20 },
  whyIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  whyText: { flex: 1, fontFamily: fonts.sans400, fontSize: 14, lineHeight: 20 },
  who: { minHeight: spacing.touchTarget, borderRadius: 20, padding: 14, gap: 10 },
  pressed: { opacity: 0.75 },
  whoHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  whoTitle: { fontFamily: fonts.sans700, fontSize: 16 },
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 16,
    paddingVertical: 4,
    paddingLeft: 4,
    paddingRight: 10,
  },
  more: { paddingVertical: 6, paddingHorizontal: 4 },
})
