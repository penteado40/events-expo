import { StyleSheet, Text, View } from 'react-native'

import type { AutoTone } from '@/shared/domain/auto-tone'
import { isFinished, type Period } from '@/shared/domain/local-dates'
import { fonts, textStyles, useTheme } from '@/shared/theme'

/**
 * A published Event with no items for the Participant (D-TimelineVazia, story 49): the schedule is
 * not out yet, not an error. In place of the Summary's cards and of the Timeline. A Finished event
 * promises nothing more: it ended with none for them, without the drawing of a Timeline to fill.
 */
export function NoScheduleYet({ tone, period }: { tone: AutoTone; period: Period }) {
  const { colors } = useTheme()
  const finished = isFinished(period, new Date())
  return (
    <View style={styles.box}>
      {!finished && <EmptyTimeline tone={tone} />}
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        {finished ? 'Este Event terminou' : 'A programação ainda não saiu'}
      </Text>
      <Text style={[textStyles.body, styles.text, { color: colors.textMuted }]}>
        {finished
          ? 'Não teve programação para você'
          : 'Quando a produção publicar os itens, eles aparecem aqui.'}
      </Text>
    </View>
  )
}

/** Two rows of a Timeline still to be filled, in the Event's color. Decorative. */
function EmptyTimeline({ tone }: { tone: AutoTone }) {
  const theme = useTheme()
  const { colors } = theme
  const soft = theme.teamChip(tone).bg
  return (
    <View
      testID="timeline-to-fill"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.drawing}
    >
      <View style={[styles.track, { borderColor: theme.timelineDot(tone) }]} />
      <View
        style={[
          styles.dot,
          styles.first,
          { backgroundColor: colors.surface, borderColor: theme.timelineDot(tone) },
        ]}
      />
      <View style={[styles.item, styles.first, { width: 60, backgroundColor: soft }]} />
      <View
        style={[
          styles.dot,
          styles.second,
          { backgroundColor: colors.surface, borderColor: colors.border, borderStyle: 'dashed' },
        ]}
      />
      <View style={[styles.item, styles.second, { width: 44, backgroundColor: colors.divider }]} />
    </View>
  )
}

const styles = StyleSheet.create({
  box: { marginTop: 40, paddingHorizontal: 16, alignItems: 'center', gap: 12 },
  title: { fontFamily: fonts.sans700, fontSize: 22, textAlign: 'center' },
  text: { lineHeight: 22, textAlign: 'center' },
  drawing: { width: 120, height: 110 },
  track: {
    position: 'absolute',
    left: 30,
    top: 0,
    bottom: 0,
    borderLeftWidth: 3,
    borderStyle: 'dashed',
    // The dot's color, softened, yet stronger than the item beside it.
    opacity: 0.35,
  },
  dot: { position: 'absolute', left: 22, width: 18, height: 18, borderRadius: 9, borderWidth: 3 },
  item: { position: 'absolute', left: 52, height: 16, borderRadius: 8 },
  first: { top: 12 },
  second: { top: 70 },
})
