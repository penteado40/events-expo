import { StyleSheet, Text, View } from 'react-native'

import { fonts, useTheme } from '@/shared/theme'

import { Button } from './button'
import { Icon, type IconName } from './icon'

type Props = {
  message: string
  /** False for a warning that is always there, like D-Ativar's: not announced as an alert. */
  alert?: boolean
  icon?: IconName
  /** Adds "Tentar de novo" (W-ErroSalvar), for a write that can be sent again as it was. */
  onRetry?: () => void
}

/** A red box with an icon (the D-Ativar warning's shape), for an error unless told. */
export function Notice({ message, alert = true, icon = 'alert', onRetry }: Props) {
  const { badge } = useTheme()
  const { bg, text } = badge('red')

  return (
    <View
      accessibilityRole={alert ? 'alert' : undefined}
      accessibilityLiveRegion={alert ? 'polite' : undefined}
      style={[styles.box, { backgroundColor: bg }]}
    >
      <View style={styles.row}>
        <Icon name={icon} color={text} size={18} />
        <Text style={[styles.message, { color: text }]}>{message}</Text>
      </View>
      {onRetry && <Button label="Tentar de novo" variant="link" onPress={onRetry} />}
    </View>
  )
}

const styles = StyleSheet.create({
  box: {
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
  },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  message: { flex: 1, fontFamily: fonts.sans400, fontSize: 13, lineHeight: 18 },
})
