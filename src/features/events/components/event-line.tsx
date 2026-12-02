import { Pressable, StyleSheet, Text, View } from 'react-native'

import { Badge, Icon } from '@/shared/components/ui'
import { autoTone } from '@/shared/domain/auto-tone'
import { initials } from '@/shared/domain/initials'
import { longDate, periodLabel } from '@/shared/domain/local-dates'
import { plural } from '@/shared/domain/plural'
import { useSession } from '@/shared/session'
import { fonts, palette, textStyles, useTheme, type Tone } from '@/shared/theme'

import type { HomeBadge, HomeLine } from '../home-lines'
import { participantsAvailable, useParticipants } from '../hooks/use-participants'
import { useSchedule } from '../hooks/use-schedule'
import { illustrationOf } from '../illustration'
import { itemsForYou } from '../personal-schedule'

/** The featured card's foot shows this many faces before "N vão". */
const FACES = 2

const BADGES: Record<Exclude<HomeBadge, null>, { label: string; tone: Tone }> = {
  cancelled: { label: 'CANCELADO', tone: 'red' },
  draft: { label: 'RASCUNHO', tone: 'gold' },
  going: { label: 'VOCÊ VAI', tone: 'green' },
}

/** What a screen reader hears for a line: name, state, when and where. */
function describe(line: HomeLine) {
  const { event, badge } = line
  return [
    event.name,
    badge && BADGES[badge].label.toLowerCase(),
    periodLabel(event.period),
    line.subtitle,
  ]
    .filter(Boolean)
    .join(', ')
}

/**
 * One Event of the Início (D-Início, Media kit: Cartões): the date column, and the row with the
 * stripe in the Event's color, or the cover card for the next Event the person goes to. Opens it.
 */
export function EventLine({ line, onPress }: { line: HomeLine; onPress: () => void }) {
  const theme = useTheme()
  const { colors } = theme
  const { tone, faded } = line
  const accent = theme.badge(tone).text

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={describe(line)}
      style={({ pressed }) => [styles.line, pressed && styles.pressed]}
    >
      <View style={styles.dates}>
        <Text style={[styles.day, { color: faded ? palette.gray[500] : accent }]}>
          {line.start.day}
        </Text>
        <Text style={[styles.month, { color: faded ? palette.gray[500] : colors.textMuted }]}>
          {line.start.month}
        </Text>
        {line.end && (
          <>
            <View style={[styles.span, { borderColor: theme.teamChip(tone).bg }]} />
            <Text style={[styles.month, { color: colors.textMuted }]}>{line.end.day}</Text>
            {line.end.month !== line.start.month && (
              <Text style={[styles.month, { color: colors.textMuted }]}>{line.end.month}</Text>
            )}
          </>
        )}
      </View>
      {line.featured ? <Cover line={line} /> : <Row line={line} />}
    </Pressable>
  )
}

function Row({ line }: { line: HomeLine }) {
  const theme = useTheme()
  const { colors } = theme
  const { tone, faded, struck, badge } = line

  return (
    <View style={[styles.row, { backgroundColor: colors.surface }]}>
      <View
        style={[
          styles.stripe,
          { backgroundColor: faded ? theme.teamChip(tone).bg : palette[tone][500] },
        ]}
      />
      <View style={styles.rowText}>
        <Text
          numberOfLines={2}
          style={[
            textStyles.cardTitle,
            { color: faded ? colors.textMuted : colors.text },
            struck && styles.struck,
          ]}
        >
          {line.event.name}
        </Text>
        <Text numberOfLines={1} style={[textStyles.caption, { color: colors.textMuted }]}>
          {line.subtitle}
        </Text>
      </View>
      {badge && <Badge {...BADGES[badge]} />}
    </View>
  )
}

/**
 * The featured card (D-Início): the cover with the badge, the name and the Event's illustration;
 * under it the place, the days and how many items reach the person ("9 itens para você"), and on
 * the right the first faces of who goes and "N vão".
 */
function Cover({ line }: { line: HomeLine }) {
  const theme = useTheme()
  const { colors } = theme
  const { tone, badge, event, days } = line
  const [from, to] = theme.cover(tone)
  const schedule = useSchedule(event.id)
  const participants = useParticipants(event.id, { enabled: participantsAvailable() })
  const viewerId = useSession((state) => state.session?.user.id)
  const forYou = schedule.data && viewerId ? itemsForYou(schedule.data, viewerId) : 0
  const meta = [
    days > 1 ? `${days} dias` : longDate(event.period.startDate),
    forYou > 0 && plural(forYou, 'item para você', 'itens para você'),
  ]
  const going = participants.data

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          boxShadow: `0 16px 30px -18px ${palette[tone][900]}99`,
        },
      ]}
    >
      <View style={[styles.cover, { backgroundImage: `linear-gradient(135deg, ${from}, ${to})` }]}>
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.illustration}
        >
          <Icon
            name={illustrationOf(event.name)}
            color="rgba(255,255,255,0.16)"
            size={130}
            strokeWidth={1.1}
          />
        </View>
        {badge && (
          <View style={styles.coverBadge}>
            <Badge {...BADGES[badge]} />
          </View>
        )}
        <Text numberOfLines={2} style={styles.coverName}>
          {event.name}
        </Text>
      </View>
      <View style={styles.cardBody}>
        <View style={styles.cardText}>
          <Text style={[styles.cardPlace, { color: theme.badge(tone).text }]}>{event.place}</Text>
          <Text style={[styles.cardMeta, { color: colors.textMuted }]}>
            {meta.filter(Boolean).join(' · ')}
          </Text>
        </View>
        {going && going.length > 0 && (
          <View style={styles.going}>
            {going.slice(0, FACES).map((person, i) => (
              <View
                key={person.userId}
                style={[
                  styles.face,
                  {
                    backgroundColor: palette[autoTone(person.userId)][100],
                    borderColor: colors.surface,
                  },
                  i > 0 && styles.faceOverlap,
                ]}
              >
                <Text style={[styles.faceLabel, { color: palette.gray[900] }]}>
                  {initials(person.name)}
                </Text>
              </View>
            ))}
            <Text style={[styles.cardMeta, styles.goingCount, { color: colors.textMuted }]}>
              {`${going.length} vão`}
            </Text>
          </View>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', gap: 12 },
  pressed: { opacity: 0.75 },
  dates: { width: 46, alignItems: 'center', paddingTop: 6, gap: 2 },
  day: { fontFamily: fonts.sans700, fontSize: 20, lineHeight: 22 },
  month: { fontFamily: fonts.sans600, fontSize: 12 },
  span: { flex: 1, minHeight: 16, borderLeftWidth: 2, borderStyle: 'dashed', marginVertical: 4 },
  row: {
    flex: 1,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stripe: { width: 8, alignSelf: 'stretch', borderRadius: 4 },
  rowText: { flex: 1, gap: 2 },
  struck: { textDecorationLine: 'line-through' },
  card: { flex: 1, borderRadius: 22, overflow: 'hidden' },
  cover: { height: 118, padding: 12, justifyContent: 'space-between' },
  illustration: { position: 'absolute', right: -14, top: -10 },
  coverBadge: { flexDirection: 'row' },
  coverName: { fontFamily: fonts.sans700, fontSize: 22, lineHeight: 26, color: '#FFFFFF' },
  cardBody: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardText: { flex: 1, gap: 2 },
  going: { flexDirection: 'row', alignItems: 'center' },
  face: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceOverlap: { marginLeft: -8 },
  faceLabel: { fontFamily: fonts.sans700, fontSize: 10 },
  goingCount: { marginLeft: 6 },
  cardPlace: { fontFamily: fonts.sans600, fontSize: 14 },
  cardMeta: { fontFamily: fonts.sans400, fontSize: 12 },
})
