import { Linking, Platform, Pressable, StyleSheet, Text } from 'react-native'

import { Icon } from '@/shared/components/ui'
import { mapSearchUrl } from '@/shared/domain/map-link'
import { fonts, spacing, useTheme } from '@/shared/theme'

/**
 * "Abrir no mapa": a search of the address text in the maps app (ADR-0021), no coordinates.
 * Nothing while the address is empty.
 */
export function OpenOnMap({ address }: { address: string }) {
  const { colors } = useTheme()
  if (address.trim() === '') return null
  return (
    <Pressable
      onPress={() => Linking.openURL(mapSearchUrl(address, Platform.OS))}
      accessibilityRole="link"
      accessibilityLabel={`Abrir no mapa: ${address.trim()}`}
      style={styles.link}
    >
      <Icon name="place" color={colors.link} size={16} />
      <Text style={[styles.label, { color: colors.link }]}>Abrir no mapa</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  link: {
    alignSelf: 'flex-start',
    minHeight: spacing.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  label: { fontFamily: fonts.sans700, fontSize: 14 },
})
