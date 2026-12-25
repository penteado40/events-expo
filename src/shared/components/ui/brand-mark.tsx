import { Fragment, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'

import { palette } from '@/shared/theme'

/** The timeline's blue line, and its length on the 24 grid. */
export const BRAND_LINE = {
  length: 16,
  path: {
    d: 'M6.5 4v16',
    stroke: palette.blue[700],
    strokeWidth: 2.3,
    strokeLinecap: 'round',
  },
} as const

/** Each row of the icon, top to bottom: the dot on the line and its item. */
export const BRAND_ROWS: readonly ReactNode[] = [
  <Fragment key="changed">
    <Circle cx={6.5} cy={7} r={2.3} fill={palette.coral[500]} />
    <Path d="M11 7h8" stroke={palette.purple[500]} strokeWidth={2.9} strokeLinecap="round" />
  </Fragment>,
  <Fragment key="item">
    <Circle cx={6.5} cy={13} r={2.3} fill={palette.blue[700]} />
    <Path d="M11 13h5.5" stroke={palette.green[500]} strokeWidth={2.9} strokeLinecap="round" />
  </Fragment>,
  <Fragment key="last">
    <Circle cx={6.5} cy={19} r={1.9} fill="#FFFFFF" stroke={palette.blue[700]} strokeWidth={1.6} />
    <Path d="M11 19h7" stroke={palette.turquoise[500]} strokeWidth={2.9} strokeLinecap="round" />
  </Fragment>,
]

/** The icon's white card; `children` gets the size of the artwork inside it. */
export function BrandCard({
  size,
  children,
}: {
  size: number
  children: (glyph: number) => ReactNode
}) {
  return (
    <View
      accessible={false}
      style={[styles.card, { width: size, height: size, borderRadius: (size * 24) / 76 }]}
    >
      {children(size * 0.62)}
    </View>
  )
}

/**
 * The W2 icon (Media kit, Marca): the white card with the blue timeline, the coral dot of what
 * changed and the items in the palette's tones.
 */
export function BrandMark({ size = 64 }: { size?: number }) {
  return (
    <BrandCard size={size}>
      {(glyph) => (
        <Svg width={glyph} height={glyph} viewBox="0 0 24 24" fill="none">
          <Path {...BRAND_LINE.path} />
          {BRAND_ROWS}
        </Svg>
      )}
    </BrandCard>
  )
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
})
