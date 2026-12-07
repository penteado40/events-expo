import { StyleSheet, Text, View } from 'react-native'

import { savedAtLabel } from '@/shared/domain/saved-at'
import { fonts, useTheme } from '@/shared/theme'

import { Button } from './button'
import { Icon } from './icon'

type Props = {
  /** When the version on screen was read (`dataUpdatedAt`). */
  readAt: number
  onRetry: () => void
}

/**
 * Shown over the last read when a new one failed (PROJ-231): what is on screen is the saved
 * version, when it is from, and "Tentar de novo". Never a code or a reason from the backend.
 */
export function OfflineNotice({ readAt, onRetry }: Props) {
  const { colors } = useTheme()

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.divider }]}
    >
      <View style={styles.row}>
        <Icon name="alert" color={colors.textMuted} size={18} />
        <View style={styles.text}>
          <Text style={[styles.title, { color: colors.text }]}>Sem conexão</Text>
          <Text style={[styles.detail, { color: colors.textMuted }]}>
            Mostrando a última versão, {savedAtLabel(readAt, new Date())}.
          </Text>
        </View>
      </View>
      <Button label="Tentar de novo" variant="link" onPress={onRetry} />
    </View>
  )
}

const styles = StyleSheet.create({
  box: {
    gap: 4,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  text: { flex: 1 },
  title: { fontFamily: fonts.sans700, fontSize: 13, lineHeight: 18 },
  detail: { fontFamily: fonts.sans400, fontSize: 12, lineHeight: 16 },
})
