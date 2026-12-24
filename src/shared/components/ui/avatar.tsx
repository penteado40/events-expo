import { StyleSheet, Text, View, type ColorValue } from 'react-native'

import { initials } from '@/shared/domain/initials'
import { fonts } from '@/shared/theme'

/** The initials' size for each avatar size of the Media kit (Componentes). */
const LABEL_SIZE = { 24: 10, 26: 10, 32: 11, 40: 13 } as const

type Props = {
  /** The person's name: the avatar shows its initials. */
  name: string
  size?: keyof typeof LABEL_SIZE
  background: ColorValue
  color: ColorValue
  /** A ring in a Team's color around it (D-Participants, D-Item). */
  ring?: string | null
  /** A border in the surface's color, for faces stacked over each other (D-Início). */
  outline?: ColorValue
}

/** A person's round avatar with their initials. Decorative: the row around it names the person. */
export function Avatar({ name, size = 40, background, color, ring, outline }: Props) {
  return (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: background },
        ring && { boxShadow: `0 0 0 2.5px ${ring}` },
        outline !== undefined && { borderWidth: 2, borderColor: outline },
      ]}
    >
      <Text style={[styles.label, { fontSize: LABEL_SIZE[size], color }]}>{initials(name)}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: fonts.sans700 },
})
