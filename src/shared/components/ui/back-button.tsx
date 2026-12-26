import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native'

import { spacing } from '@/shared/theme'

import { Icon } from './icon'

type Props = {
  onPress: () => void
  /** Where it sits, for a screen that floats it over its header. */
  style?: StyleProp<ViewStyle>
  /** Over a header that is already dark (the Super admin's), where a darkened disc would vanish. */
  onDark?: boolean
}

/** The round "Voltar" over a colored header: the white chevron on a darkened disc, 44 pt. */
export function BackButton({ onPress, style, onDark = false }: Props) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Voltar"
      style={({ pressed }) => [
        styles.back,
        onDark && styles.onDark,
        style,
        pressed && styles.pressed,
      ]}
    >
      <Icon name="back" color="#FFFFFF" size={20} strokeWidth={2} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  back: {
    width: spacing.touchTarget,
    height: spacing.touchTarget,
    borderRadius: spacing.touchTarget / 2,
    backgroundColor: 'rgba(0,0,0,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  onDark: { backgroundColor: 'rgba(255,255,255,0.12)' },
  pressed: { opacity: 0.75 },
})
