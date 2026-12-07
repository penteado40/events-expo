import { Pressable, StyleSheet, Text } from 'react-native'

import { fonts, useTheme } from '@/shared/theme'

/**
 * "No Resumo" (the Highlight) as a switch: on a Field's header and on the item itself. `label` is
 * what a screen reader says ("Obs no Resumo"); the pill always reads "no Resumo".
 */
export function SummarySwitch({
  label,
  value,
  onToggle,
  text = 'no Resumo',
}: {
  label: string
  value: boolean
  onToggle: () => void
  text?: string
}) {
  const { colors } = useTheme()
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      hitSlop={4}
      style={[
        styles.pill,
        value
          ? { backgroundColor: colors.action, borderColor: colors.action }
          : { borderColor: colors.border },
      ]}
    >
      <Text
        style={[
          styles.label,
          value
            ? { color: colors.onAction, fontFamily: fonts.sans600 }
            : { color: colors.textMuted },
        ]}
      >
        {text}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  pill: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1.5,
    justifyContent: 'center',
  },
  label: { fontFamily: fonts.sans400, fontSize: 13 },
})
