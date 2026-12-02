import { useRouter } from 'expo-router'
import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Icon } from '@/shared/components/ui'
import type { AutoTone } from '@/shared/domain/auto-tone'
import { spacing, useTheme } from '@/shared/theme'

import type { Illustration } from '../illustration'

/** The status bar the design's 390×844 frames draw: their covers count it in their height. */
const FRAME_STATUS_BAR = 44

/**
 * Where each board draws the illustration: its size, its corner offsets, and how faint its white
 * stroke is (D-Resumo, D-Item, the featured card of D-Início).
 */
const ILLUSTRATION_AT = {
  summary: { size: 230, right: -40, top: -10, color: 'rgba(255,255,255,0.14)', stroke: 1 },
  item: { size: 200, right: -24, top: 0, color: 'rgba(255,255,255,0.14)', stroke: 1 },
  featured: { size: 130, right: -14, top: -10, color: 'rgba(255,255,255,0.16)', stroke: 1.1 },
} as const

export type IllustrationBoard = keyof typeof ILLUSTRATION_AT

/** The large icon drawn faintly in a cover's corner, placed as its board draws it. Decorative. */
export function CoverIllustration({
  name,
  board,
}: {
  name: Illustration
  board: IllustrationBoard
}) {
  const at = ILLUSTRATION_AT[board]
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.illustration, { right: at.right, top: at.top }]}
    >
      <Icon name={name} color={at.color} size={at.size} strokeWidth={at.stroke} />
    </View>
  )
}

type Props = {
  tone: AutoTone
  /** The cover's height under the status bar: D-Resumo 156 (200 in the frame), D-Item 146. */
  height: number
  /** The illustration, where the board has one (not D-Rascunho). */
  illustration?: { name: Illustration; board: Exclude<IllustrationBoard, 'featured'> }
  /** What the bar has on the right of "Voltar": the Group's or Event's name, or "Editar". */
  children?: ReactNode
}

/**
 * The cover of an Event's screens (D-Resumo, D-Item, D-Rascunho): the Event's gradient, rounded at
 * the bottom, its bar under the status bar with "Voltar", the white card rising over its foot.
 * Where the device draws no status bar (the web), the cover keeps the frame's full height, so the
 * card sits as low.
 */
export function EventCover({ tone, height, illustration, children }: Props) {
  const theme = useTheme()
  const router = useRouter()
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
      {illustration && <CoverIllustration {...illustration} />}
      <View style={[styles.bar, { top: insets.top + 8 }]}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          style={styles.back}
        >
          <Icon name="back" color="#FFFFFF" size={20} strokeWidth={2} />
        </Pressable>
        {children}
      </View>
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
  back: {
    width: spacing.touchTarget,
    height: spacing.touchTarget,
    borderRadius: spacing.touchTarget / 2,
    backgroundColor: 'rgba(0,0,0,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
})
