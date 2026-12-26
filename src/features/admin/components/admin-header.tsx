import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { palette, textStyles } from '@/shared/theme'

type Props = {
  title: string
  subtitle?: string
  /** What stands at each end of the top row. */
  left: ReactNode
  right: ReactNode
  /** Between its rows: 12 on the list, 10 on a Group (the canvas). */
  gap?: number
}

/** The platform's dark header (D-AdminGroups), gray 900 → blue 900, the same in both modes. */
export function AdminHeader({ title, subtitle, left, right, gap = 10 }: Props) {
  const insets = useSafeAreaInsets()
  return (
    <View style={[styles.header, { paddingTop: insets.top + 8, gap }]}>
      <View style={styles.top}>
        {left}
        {right}
      </View>
      <Text accessibilityRole="header" style={[textStyles.display, styles.title]}>
        {title}
        <Text style={styles.dot}>·</Text>
      </Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  )
}

/** "SUPER ADMIN", in the same blue on every platform screen and in both modes. */
export function SuperAdminBadge() {
  return <Text style={[textStyles.badge, styles.badge]}>Super admin</Text>
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 20,
    paddingBottom: 22,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    backgroundImage: `linear-gradient(160deg, ${palette.gray[900]}, ${palette.blue[900]})`,
  },
  top: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { color: '#FFFFFF' },
  dot: { color: palette.coral[100] },
  subtitle: { ...textStyles.body, fontSize: 14, color: '#A9BFEA' },
  badge: {
    color: palette.blue[900],
    backgroundColor: palette.blue[100],
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    overflow: 'hidden',
  },
})
