import { StyleSheet, Text } from 'react-native'

import { textStyles, useTheme, type Tone } from '@/shared/theme'

/**
 * A state badge (Media kit, Componentes): small, in caps, always with text so the state is never
 * told by color alone. Coral changed/new, green going, gold Draft, red Cancelled, gray removed or
 * no longer so (`struck`).
 */
export function Badge({
  label,
  tone,
  struck = false,
}: {
  label: string
  tone: Tone
  /** A state it no longer has, read out "antes rascunho". */
  struck?: boolean
}) {
  const { bg, text } = useTheme().badge(tone)
  return (
    <Text
      accessibilityLabel={struck ? `antes ${label.toLowerCase()}` : undefined}
      style={[
        styles.badge,
        textStyles.badge,
        { backgroundColor: bg, color: text },
        struck && styles.struck,
      ]}
    >
      {label}
    </Text>
  )
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  struck: { textDecorationLine: 'line-through' },
})
