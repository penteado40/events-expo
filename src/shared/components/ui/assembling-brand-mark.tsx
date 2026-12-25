import { useEffect, type ReactNode } from 'react'
import { StyleSheet } from 'react-native'
import Animated, {
  Easing,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'

import { BRAND_LINE, BRAND_ROWS, BrandCard, BrandMark } from './brand-mark'

/** One turn: the icon assembles in its first quarter, holds, and fades out to start again. */
const TURN_MS = 3200

/** The part of the turn in which each row (dot and item) comes in, top to bottom. */
const ROW_ENTERS = [
  [0.05, 0.13],
  [0.11, 0.19],
  [0.17, 0.25],
] as const
const LINE_ENDS = 0.16

/** How long the icon takes to assemble: until its last row is in (0.8 s). */
export const ASSEMBLE_MS = TURN_MS * ROW_ENTERS[2][1]

const FADE_STARTS = 0.9

const AnimatedPath = Animated.createAnimatedComponent(Path)

/** 0 → 1 between two moments of the turn, slowing down at the end. */
function entered(turn: number, from: number, to: number) {
  'worklet'
  return Easing.out(Easing.quad)(interpolate(turn, [from, to], [0, 1], 'clamp'))
}

/** The end of the turn, when everything on the card fades out together. */
function fading(turn: number) {
  'worklet'
  return interpolate(turn, [FADE_STARTS, 1], [1, 0], 'clamp')
}

/**
 * The brand's icon assembling inside its white card, over and over (D-Abertura-Animada): the line
 * draws itself and the rows slide in. Under reduced motion it is the icon, complete and still.
 */
export function AssemblingBrandMark({ size }: { size: number }) {
  return useReducedMotion() ? <BrandMark size={size} /> : <Assembling size={size} />
}

function Assembling({ size }: { size: number }) {
  const turn = useSharedValue(0)

  useEffect(() => {
    turn.set(withRepeat(withTiming(1, { duration: TURN_MS, easing: Easing.linear }), -1))
  }, [turn])

  const line = useAnimatedProps(() => ({
    strokeDashoffset: BRAND_LINE.length * (1 - entered(turn.get(), 0, LINE_ENDS)),
    opacity: fading(turn.get()),
  }))

  return (
    <BrandCard size={size}>
      {(glyph) => (
        <>
          <Svg width={glyph} height={glyph} viewBox="0 0 24 24" fill="none">
            <AnimatedPath
              {...BRAND_LINE.path}
              strokeDasharray={[BRAND_LINE.length, BRAND_LINE.length]}
              animatedProps={line}
            />
          </Svg>
          {BRAND_ROWS.map((row, index) => (
            <Row key={index} turn={turn} enters={ROW_ENTERS[index]} slide={(-2 * glyph) / 24}>
              <Svg width={glyph} height={glyph} viewBox="0 0 24 24" fill="none">
                {row}
              </Svg>
            </Row>
          ))}
        </>
      )}
    </BrandCard>
  )
}

type RowProps = {
  turn: SharedValue<number>
  enters: readonly [number, number]
  /** Where it slides in from. */
  slide: number
  children: ReactNode
}

function Row({ turn, enters: [from, to], slide, children }: RowProps) {
  const style = useAnimatedStyle(() => {
    const shown = entered(turn.get(), from, to)
    return {
      opacity: shown * fading(turn.get()),
      transform: [{ translateX: slide * (1 - shown) }],
    }
  })
  return <Animated.View style={[styles.row, style]}>{children}</Animated.View>
}

const styles = StyleSheet.create({
  row: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
})
