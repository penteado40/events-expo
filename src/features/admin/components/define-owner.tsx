import { useState } from 'react'
import { StyleSheet, Text, TextInput, View } from 'react-native'

import { Button, Notice } from '@/shared/components/ui'
import { isEmail } from '@/shared/domain/email'
import {
  checkPersonForm,
  EMPTY_PERSON_FORM,
  personErrorsFromApi,
  type PersonErrors,
  type PersonForm,
} from '@/shared/domain/person-form'
import { errorMessage } from '@/shared/lib/api-error'
import { fonts, palette, useTheme } from '@/shared/theme'

import type { AddedPerson, GroupMember } from '../api'
import { useAddOwner, usePromoteToOwner } from '../hooks/use-platform-groups'
import { ContactFields } from './contact-fields'

/** An Owner that was sent and refused: what was typed, and what is wrong with it. */
export type OwnerAttempt = { form: PersonForm; errors: PersonErrors }

type Props = {
  groupId: number
  members: GroupMember[]
  /** Starts from an attempt that failed, with nothing to type again. */
  failed?: OwnerAttempt
  /** An Owner is about to be defined: what a demotion was refused for no longer holds. */
  onDefine: () => void
  onAdded: (person: AddedPerson, phone: string) => void
}

/**
 * "Definir Owner pelo e-mail" (D-AdminGroup): the email of a Viewer makes them an Owner at once;
 * only for someone outside the Group do name and phone show, before they are added.
 */
export function DefineOwner({ groupId, members, failed, onDefine, onAdded }: Props) {
  const { colors, badge } = useTheme()
  const promote = usePromoteToOwner(groupId)
  const add = useAddOwner(groupId)
  const [form, setForm] = useState(failed?.form ?? EMPTY_PERSON_FORM)
  const [errors, setErrors] = useState<PersonErrors>(failed?.errors ?? {})
  const [asksContact, setAsksContact] = useState(failed !== undefined)
  const [focused, setFocused] = useState(false)

  const edit = (field: keyof PersonForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined, form: undefined }))
    // Another email is another person: who they are is asked again.
    if (field === 'email') setAsksContact(false)
  }

  const saving = promote.isPending || add.isPending

  const define = () => {
    // The keyboard submits too: a second write would take the place of the first and lose its link.
    if (saving) return
    const email = form.email.trim().toLowerCase()
    const member = members.find((m) => m.email.toLowerCase() === email)
    if (member?.role === 'OWNER') {
      setErrors({ email: `${member.name} já é Owner deste Group.` })
      return
    }
    if (member) {
      onDefine()
      promote.mutate(member.userId, {
        onSuccess: () => {
          setForm(EMPTY_PERSON_FORM)
          setErrors({})
          setAsksContact(false)
        },
        onError: (error) => setErrors({ form: errorMessage(error) }),
      })
      return
    }
    if (!asksContact && isEmail(email)) {
      setErrors({})
      setAsksContact(true)
      return
    }
    const { errors: found, person } = checkPersonForm(form)
    // Until name and phone are asked for, only the email can be wrong.
    setErrors(asksContact ? found : { email: found.email })
    if (!person || !asksContact) return
    onDefine()
    add.mutate(person, {
      onSuccess: (added) => onAdded(added, person.phone),
      onError: (error) => setErrors(personErrorsFromApi(error)),
    })
  }

  const danger = badge('red').text
  const button = (
    <Button
      label="Definir"
      loading={saving}
      onPress={define}
      style={asksContact ? undefined : styles.inlineButton}
    />
  )

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        Definir Owner pelo e-mail
      </Text>
      <View style={styles.row}>
        <TextInput
          value={form.email}
          onChangeText={(value) => edit('email', value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={define}
          placeholder="email@exemplo.com"
          placeholderTextColor={palette.gray[500]}
          accessibilityLabel="E-mail do novo Owner"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          style={[
            styles.input,
            {
              color: colors.text,
              borderColor: errors.email ? danger : focused ? colors.link : colors.border,
            },
          ]}
        />
        {!asksContact && button}
      </View>
      {errors.email ? (
        <Text accessibilityLiveRegion="polite" style={[styles.hint, { color: danger }]}>
          {errors.email}
        </Text>
      ) : null}
      {asksContact ? (
        <>
          <Text style={[styles.hint, { color: colors.textMuted }]}>
            Nome e telefone só valem se a pessoa ainda não tem conta.
          </Text>
          <ContactFields form={form} errors={errors} onEdit={edit} />
          {button}
        </>
      ) : (
        <Text style={[styles.hint, { color: colors.textMuted }]}>
          Quem já é Viewer vira Owner. Um e-mail novo vira convite.
        </Text>
      )}
      {errors.form ? <Notice message={errors.form} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, padding: 14, gap: 10 },
  title: { fontFamily: fonts.sans700, fontSize: 15 },
  row: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    minWidth: 0,
    height: 48,
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 12,
    fontFamily: fonts.sans400,
    // 16, not the canvas' 15: below it, Safari on the iPhone zooms into the field.
    fontSize: 16,
  },
  inlineButton: { height: 48, borderRadius: 14, paddingHorizontal: 16 },
  hint: { fontFamily: fonts.sans400, fontSize: 12, lineHeight: 17 },
})
