import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'

/** How far the thumb goes to each side of the middle. */
const TRAVEL = 45

/** The slow connection's bar (D-Abertura-Demora): still, in the middle, under reduced motion. */
export function LoadingBar() {
  const reducedMotion = useReducedMotion()
  const offset = useSharedValue(reducedMotion ? 0 : -TRAVEL)

  useEffect(() => {
    if (reducedMotion) return
    const run = withTiming(TRAVEL, { duration: 1100, easing: Easing.inOut(Easing.ease) })
    offset.set(withRepeat(run, -1, true))
  }, [reducedMotion, offset])

  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() }] }))

  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Carregando" style={styles.box}>
      <View style={styles.track}>
        <Animated.View style={[styles.thumb, slide]} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { height: 26, justifyContent: 'center' },
  track: {
    width: 140,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.25)',
    overflow: 'hidden',
    alignItems: 'center',
  },
  thumb: { width: 50, height: 5, borderRadius: 3, backgroundColor: '#FFFFFF' },
})
