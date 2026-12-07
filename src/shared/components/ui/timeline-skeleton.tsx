import { StyleSheet, View } from 'react-native'

import { useTheme } from '@/shared/theme'

/** The cards' heights: four item rows and, in the middle, a featured one. */
const ROWS = [56, 56, 110, 56, 56]

/**
 * D-Hoje-Carregando's Timeline: a day heading, then rows with the time column, the dot and the
 * card, so the screen does not jump when the items arrive. Read as one "Carregando".
 */
export function TimelineSkeleton() {
  const { colors } = useTheme()
  const block = { backgroundColor: colors.divider }

  return (
    <View accessible accessibilityLabel="Carregando" style={styles.list}>
      <View style={[styles.heading, block]} />
      {ROWS.map((height, index) => (
        <View key={index} style={styles.row}>
          <View style={styles.time}>
            <View style={[styles.line, block, { width: 36 }]} />
          </View>
          <View style={[height > 56 ? styles.dotFeatured : styles.dot, block]} />
          {height > 56 ? (
            <View style={[styles.featured, block]} />
          ) : (
            <View style={[styles.card, { backgroundColor: colors.surface }]}>
              <View style={[styles.line, block, { width: 100 + ((index * 30) % 60) }]} />
              <View style={[styles.line, block, { width: 90, height: 10 }]} />
            </View>
          )}
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  list: { gap: 14 },
  heading: { width: 110, height: 22, borderRadius: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  time: { width: 48 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  dotFeatured: { width: 16, height: 16, borderRadius: 8 },
  card: {
    flex: 1,
    height: 56,
    borderRadius: 16,
    paddingHorizontal: 14,
    gap: 8,
    justifyContent: 'center',
  },
  featured: { flex: 1, height: 110, borderRadius: 18 },
  line: { height: 14, borderRadius: 7 },
})
