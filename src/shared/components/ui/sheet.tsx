import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'

import { palette, textStyles, useTheme } from '@/shared/theme'

type Props = {
  visible: boolean
  title: string
  onClose: () => void
  children: ReactNode
}

/** The iOS drawer curve: a fast start that settles softly. */
const DRAWER = Easing.bezier(0.32, 0.72, 0, 1)
// Under the system's reduced motion, Reanimated skips both: the sheet and the scrim just appear.
const ENTER = { duration: 300, easing: DRAWER }
/** Leaving is quicker than arriving: the person already decided. */
const EXIT = { duration: 220, easing: DRAWER }

/**
 * A low sheet (Media kit, Navegação e folhas): floating 8 pt off the edges, with the handle and the
 * title with the coral "·". The backdrop only fades while the sheet rises on its own; tapping
 * outside or the system back lowers the sheet first and only then asks to close. The owner closes
 * it in `onClose` (sets `visible` to false): every sheet of the app does.
 */
export function Sheet({ visible, title, onClose, children }: Props) {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const window = useWindowDimensions()
  const bottom = Math.max(insets.bottom, 8)

  // The Modal opens with `visible` but outlives it until the sheet is down.
  const [mounted, setMounted] = useState(visible)
  if (visible && !mounted) setMounted(true)
  const wasVisible = useRef(false)
  const closing = useRef(false)
  const progress = useSharedValue(0)
  // Off screen until measured, so the first frame never shows the sheet in place.
  const travel = useSharedValue(window.height)

  /** Lowers the sheet and the scrim, then runs `then` on the JS thread. */
  const lower = (then: () => void) => {
    progress.set(
      withTiming(0, EXIT, (finished) => {
        if (finished) scheduleOnRN(then)
      }),
    )
  }

  useEffect(() => {
    if (visible) {
      closing.current = false
      progress.set(withTiming(1, ENTER))
    } else if (wasVisible.current) {
      // Closed by its owner (an option picked): lower the sheet, then let the Modal go.
      lower(() => setMounted(false))
    }
    wasVisible.current = visible
    // `lower` only reads the shared value and the stable `setMounted`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, progress])

  const requestClose = () => {
    if (closing.current) return
    closing.current = true
    lower(() => {
      setMounted(false)
      onClose()
    })
  }

  const scrim = useAnimatedStyle(() => ({ opacity: progress.get() }))
  const rise = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.get()) * travel.get() }],
  }))

  return (
    <Modal
      testID="sheet"
      visible={mounted}
      transparent
      animationType="none"
      onRequestClose={requestClose}
    >
      <Animated.View style={[styles.overlay, scrim]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar"
          onPress={requestClose}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <Animated.View
        accessibilityViewIsModal
        onLayout={(e) => travel.set(e.nativeEvent.layout.height + bottom)}
        style={[styles.sheet, { backgroundColor: colors.surface, bottom }, rise]}
      >
        <View style={[styles.handle, { backgroundColor: colors.border }]} />
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          {title}
          <Text style={{ color: palette.coral[500] }}>·</Text>
        </Text>
        {children}
      </Animated.View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(21,23,28,0.45)' },
  sheet: {
    position: 'absolute',
    left: 8,
    right: 8,
    borderRadius: 32,
    paddingTop: 12,
    paddingHorizontal: 20,
    paddingBottom: 24,
    gap: 14,
    boxShadow: '0 -10px 40px -10px rgba(21,23,28,0.4)',
  },
  handle: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center' },
  title: { ...textStyles.title, fontSize: 22, lineHeight: 26 },
})
