import { StyleSheet, Text } from 'react-native'

import { palette, textStyles, useTheme } from '@/shared/theme'

import { Button } from './button'
import { Sheet } from './sheet'

type Props = {
  visible: boolean
  /** The question: "Cancelar Saída Manaus?". */
  title: string
  /** What happens on confirming, and whether it can be undone. */
  message: string
  confirmLabel: string
  backLabel?: string
  loading: boolean
  /** Why the last try failed, where the sheet stays open to try again. */
  error?: string | null
  onConfirm: () => void
  onClose: () => void
  /** Where the back button goes, if not out of the sheet. */
  onBack?: () => void
}

/** The sheet that asks before a write that removes or cancels something. */
export function ConfirmSheet({
  visible,
  title,
  message,
  confirmLabel,
  backLabel = 'Voltar',
  loading,
  error,
  onConfirm,
  onClose,
  onBack = onClose,
}: Props) {
  const { colors } = useTheme()
  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      <Text style={[textStyles.body, { color: colors.textMuted }]}>{message}</Text>
      {error ? <Text style={[textStyles.body, styles.error]}>{error}</Text> : null}
      <Button label={confirmLabel} variant="danger" loading={loading} onPress={onConfirm} />
      <Button label={backLabel} variant="link" onPress={onBack} />
    </Sheet>
  )
}

const styles = StyleSheet.create({ error: { color: palette.red[700] } })
