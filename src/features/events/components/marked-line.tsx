import { Fragment } from 'react'
import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native'

import { fonts, useTheme } from '@/shared/theme'

import type { MarkedText } from '../since-last-seen'

/**
 * Short texts on one line, "Teatro Amazonas · Figurino: verde", each with what the person saw last
 * struck and muted before it, and what is now in bold coral. For inside a card that is read out
 * whole (`spokenLine`). Over a cover's gradient, where neither the gray nor the coral can be read,
 * the struck value keeps the line's `color` and `now` gives the one of the new value.
 */
export function MarkedLine({
  parts,
  color,
  now,
  style,
}: {
  parts: MarkedText[]
  color: string
  now?: string
  style?: StyleProp<TextStyle>
}) {
  const { colors, badge } = useTheme()
  const wasColor = now ? color : colors.textMuted
  const nowStyle = { fontFamily: fonts.sans700, color: now ?? badge('coral').text }
  return (
    <Text style={[style, { color }]}>
      {parts.map(({ name, value, was }, i) => (
        <Fragment key={i}>
          {i > 0 && ' · '}
          {name !== null && `${name}: `}
          {!!was && <Text style={[styles.struck, { color: wasColor }]}>{was}</Text>}
          {!!was && value !== null && ' '}
          {was !== null && value !== null ? <Text style={nowStyle}>{value}</Text> : value}
        </Fragment>
      ))}
    </Text>
  )
}

const styles = StyleSheet.create({ struck: { textDecorationLine: 'line-through' } })
