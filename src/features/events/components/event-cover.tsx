import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Icon } from '@/shared/components/ui'
import type { AutoTone } from '@/shared/domain/auto-tone'
import { useTheme } from '@/shared/theme'

import type { Illustration } from '../illustration'

/** The status bar the design's 390×844 frames draw: their covers count it in their height. */
const FRAME_STATUS_BAR = 44

type Props = {
  tone: AutoTone
  /** The cover's height under the status bar: D-Resumo 156 (200 in the frame), D-Item 146. */
  height: number
  /** The large icon drawn faintly in the corner, where the design has one. */
  illustration?: { name: Illustration; size: number; right: number; top: number }
  /** The bar at the top: "Voltar", and the Group's or Event's name or "Editar". */
  children: ReactNode
}

/**
 * The cover of an Event's screens (D-Resumo, D-Item, D-Rascunho): the Event's gradient, rounded at
 * the bottom, its bar under the status bar, the white card rising over its foot. Where the device
 * draws no status bar (the web), the cover keeps the frame's full height, so the card sits as low.
 */
export function EventCover({ tone, height, illustration, children }: Props) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const [from, to] = theme.cover(tone)

  return (
    <View
      style={[
        styles.cover,
        {
          height: Math.max(insets.top, FRAME_STATUS_BAR) + height,
          backgroundImage: `linear-gradient(135deg, ${from}, ${to})`,
        },
      ]}
    >
      {illustration && (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.illustration, { right: illustration.right, top: illustration.top }]}
        >
          <Icon
            name={illustration.name}
            color="rgba(255,255,255,0.14)"
            size={illustration.size}
            strokeWidth={1}
          />
        </View>
      )}
      <View style={[styles.bar, { top: insets.top + 8 }]}>{children}</View>
    </View>
  )
}

const styles = StyleSheet.create({
  cover: { borderBottomLeftRadius: 32, borderBottomRightRadius: 32, overflow: 'hidden' },
  illustration: { position: 'absolute' },
  bar: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
})
