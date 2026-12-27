import { StyleSheet, Text, View } from 'react-native'

import { autoTone } from '@/shared/domain/auto-tone'
import { initials } from '@/shared/domain/initials'
import { fonts, useTheme } from '@/shared/theme'

/** Initials on the person's automatic tone; a loose name, with no login, dashed and gray. */
export function PersonAvatar({ person }: { person: { userId: number | null; name: string } }) {
  const { teamChip, colors } = useTheme()
  const chip = teamChip(person.userId === null ? 'gray' : autoTone(person.userId))
  return (
    <View
      style={[
        styles.avatar,
        { backgroundColor: chip.bg },
        person.userId === null && [styles.loose, { borderColor: colors.border }],
      ]}
    >
      <Text style={[styles.initials, { color: chip.text }]}>{initials(person.name)}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loose: { borderWidth: 2, borderStyle: 'dashed' },
  initials: { fontFamily: fonts.sans700, fontSize: 12 },
})
