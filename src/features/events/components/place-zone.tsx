import { Pressable, StyleSheet, Text, View } from 'react-native'

import { Icon } from '@/shared/components/ui'
import { timezoneCity } from '@/shared/domain/timezones'
import { fonts, spacing, textStyles, useTheme } from '@/shared/theme'

/**
 * The timezone of an item's place in "Onde" (ADR-0021): hidden behind "Fuso do Event · São Paulo ·
 * trocar" while the place uses the Event's, open with the chosen zone once it differs from it.
 */
export function PlaceZone({
  open,
  eventTimezone,
  zoneLabel,
  error,
  onPick,
}: {
  open: boolean
  eventTimezone: string
  /** The chosen zone as the picker shows it, with its offset. */
  zoneLabel: string
  error?: string
  onPick: () => void
}) {
  const { colors, badge } = useTheme()
  const danger = badge('red').text
  if (!open) {
    return (
      <View style={styles.hidden}>
        <Text style={[textStyles.caption, styles.hiddenText, { color: colors.textMuted }]}>
          {`Fuso do Event · ${timezoneCity(eventTimezone)}`}
        </Text>
        <Pressable
          onPress={onPick}
          accessibilityRole="button"
          accessibilityLabel="Trocar o fuso do lugar"
          style={styles.swap}
        >
          <Text style={[styles.swapLabel, { color: colors.link }]}>trocar</Text>
        </Pressable>
      </View>
    )
  }
  return (
    <>
      <Pressable
        onPress={onPick}
        accessibilityRole="button"
        accessibilityLabel={`Fuso do lugar: ${zoneLabel}`}
        style={[
          styles.picker,
          { backgroundColor: colors.surface, borderColor: error ? danger : colors.border },
        ]}
      >
        <View style={styles.pickerText}>
          <Text style={[styles.pickerLabel, { color: colors.textMuted }]}>Fuso do lugar</Text>
          <Text style={[styles.pickerValue, { color: colors.text }]}>{zoneLabel}</Text>
        </View>
        <Icon name="chevronDown" color={colors.textMuted} size={18} strokeWidth={2} />
      </Pressable>
      {error && <Text style={[styles.error, { color: danger }]}>{error}</Text>}
      <Text style={[textStyles.caption, { color: colors.textMuted }]}>
        A hora é sempre a do lugar, nunca convertida.
      </Text>
    </>
  )
}

const styles = StyleSheet.create({
  hidden: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  hiddenText: { flexShrink: 1 },
  swap: { minHeight: spacing.touchTarget, justifyContent: 'center', paddingHorizontal: 8 },
  swapLabel: { fontFamily: fonts.sans700, fontSize: 14 },
  picker: {
    borderWidth: 1.5,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pickerText: { flex: 1, gap: 2 },
  pickerLabel: { fontFamily: fonts.sans600, fontSize: 12 },
  pickerValue: { fontFamily: fonts.sans400, fontSize: 16 },
  error: { fontFamily: fonts.sans400, fontSize: 13, lineHeight: 18 },
})
