import { useRouter } from 'expo-router'
import { Pressable, StyleSheet, Text } from 'react-native'

import { autoTone } from '@/shared/domain/auto-tone'
import { initials } from '@/shared/domain/initials'
import { useSession } from '@/shared/session'
import { fonts, palette, spacing } from '@/shared/theme'

/**
 * The User's initials in the Group header (D-Início) and in the platform's: opens the Perfil over the tabs. A
 * ring in the User's own color.
 */
export function ProfileButton() {
  const router = useRouter()
  const user = useSession((state) => state.session?.user)
  if (!user) return null
  return (
    <Pressable
      onPress={() => router.push('/profile')}
      accessibilityRole="button"
      accessibilityLabel="Perfil"
      style={[styles.avatar, { boxShadow: `0 0 0 3px ${palette[autoTone(user.id)][100]}` }]}
    >
      <Text style={styles.label}>{initials(user.name)}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  avatar: {
    width: spacing.touchTarget,
    height: spacing.touchTarget,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontFamily: fonts.sans700, fontSize: 14, color: palette.blue[900] },
})
