import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native'

import { textStyles, useTheme } from '@/shared/theme'

/**
 * What the person saw at their Last seen, struck and muted above or beside what is now (stories
 * 25, 32), read out "antes 15:00". Small by default; `style` sizes it to its place.
 */
export function WasText({ value, style }: { value: string; style?: StyleProp<TextStyle> }) {
  const { colors } = useTheme()
  return (
    <Text
      accessibilityLabel={`antes ${value}`}
      style={[textStyles.caption, { color: colors.textMuted }, style, styles.struck]}
    >
      {value}
    </Text>
  )
}

const styles = StyleSheet.create({ struck: { textDecorationLine: 'line-through' } })
