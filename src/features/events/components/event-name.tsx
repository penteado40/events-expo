import { StyleSheet, Text, type TextStyle } from 'react-native'

import { fonts, useTheme } from '@/shared/theme'

import type { Event } from '../api'

/** The Event's name on the card over its cover; Cancelled, struck and muted (D-Cancelado). */
export function EventName({
  event,
  size,
}: {
  event: Pick<Event, 'name' | 'cancelled'>
  size: NonNullable<TextStyle['fontSize']>
}) {
  const { colors } = useTheme()
  return (
    <Text
      accessibilityRole="header"
      style={[
        styles.name,
        { fontSize: size, color: event.cancelled ? colors.textMuted : colors.text },
        event.cancelled && styles.struck,
      ]}
    >
      {event.name}
    </Text>
  )
}

const styles = StyleSheet.create({
  name: { fontFamily: fonts.sans700, lineHeight: 30 },
  struck: { textDecorationLine: 'line-through' },
})
