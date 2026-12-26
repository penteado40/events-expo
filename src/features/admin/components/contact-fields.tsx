import { StyleSheet, Text, View } from 'react-native'

import { TextField } from '@/shared/components/ui'
import type { PersonErrors, PersonForm } from '@/shared/domain/person-form'
import { fonts, useTheme } from '@/shared/theme'

type Props = {
  form: PersonForm
  errors: PersonErrors
  onEdit: (field: 'name' | 'phone', value: string) => void
}

/**
 * Name and phone of an Owner from outside the Group (not in the canvas, approved in PROJ-221): the
 * API asks for both every time, but uses them only when the email has no account yet.
 */
export function ContactFields({ form, errors, onEdit }: Props) {
  const { colors } = useTheme()
  return (
    <View style={styles.fields}>
      <Text style={[styles.hint, { color: colors.textMuted }]}>
        Nome e telefone só valem se a pessoa ainda não tem conta.
      </Text>
      <TextField
        label="Nome"
        value={form.name}
        onChangeText={(value) => onEdit('name', value)}
        error={errors.name}
        autoCapitalize="words"
        autoComplete="off"
      />
      <TextField
        label="Telefone com DDI"
        value={form.phone}
        onChangeText={(value) => onEdit('phone', value)}
        error={errors.phone}
        keyboardType="phone-pad"
        autoComplete="off"
      />
    </View>
  )
}

const styles = StyleSheet.create({
  fields: { gap: 10 },
  hint: { fontFamily: fonts.sans400, fontSize: 13, lineHeight: 19 },
})
