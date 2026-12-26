import { useRouter } from 'expo-router'
import { useState } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { AddedPersonScreen } from '@/shared/components/invite'
import { Button, Notice, TextField } from '@/shared/components/ui'
import {
  checkPersonForm,
  EMPTY_PERSON_FORM,
  personErrorsFromApi,
  type PersonErrors,
  type PersonForm,
} from '@/shared/domain/person-form'
import { nameProblem } from '@/shared/domain/person-name'
import { ApiError, errorMessage } from '@/shared/lib/api-error'
import { fonts, palette, spacing, textStyles, useTheme } from '@/shared/theme'

import { useCreateGroup } from '../hooks/use-platform-groups'
import { backToGroups } from '../back-to-groups'
import { AdminGroupScreen } from './admin-group-screen'
import { SuperAdminBadge } from './admin-header'
import { ContactFields } from './contact-fields'

/**
 * "Novo Group" (D-AdminNovoGroup, PROJ-221): a name and, if known, the first Owner by email. Then
 * the Group's screen, or first the Owner's Activation link. When the Group is created but its Owner
 * is not, the Group's screen takes over with what was typed, so only the Owner is tried again.
 */
export function NewGroupScreen() {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const create = useCreateGroup()
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [owner, setOwner] = useState(EMPTY_PERSON_FORM)
  const [errors, setErrors] = useState<PersonErrors>({})
  const withOwner = owner.email.trim() !== ''

  const editOwner = (field: keyof PersonForm, value: string) => {
    setOwner((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
  }

  const submit = () => {
    const problem = nameProblem(name.trim(), 'Informe o nome do Group.')
    const checked = withOwner ? checkPersonForm(owner) : { errors: {}, person: null }
    setNameError(problem)
    setErrors(checked.errors)
    if (problem || Object.keys(checked.errors).length > 0) return
    create.mutate(
      { name: name.trim(), owner: checked.person },
      {
        onSuccess: ({ group }) => {
          if (!checked.person) router.replace(`/admin/groups/${group.id}`)
        },
      },
    )
  }

  if (create.data?.added) {
    const { group, added } = create.data
    return (
      <AddedPersonScreen
        person={added}
        phone={owner.phone.trim()}
        groupName={group.name}
        onDone={() => router.replace(`/admin/groups/${group.id}`)}
      />
    )
  }
  if (create.data?.ownerError) {
    const failedOwner = { form: owner, errors: personErrorsFromApi(create.data.ownerError) }
    return <AdminGroupScreen groupId={create.data.group.id} failedOwner={failedOwner} />
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.screen, { backgroundColor: colors.bg }]}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.body, { paddingTop: insets.top + 12 }]}
      >
        <View style={styles.bar}>
          <Pressable
            onPress={() => backToGroups(router)}
            accessibilityRole="button"
            accessibilityLabel="Cancelar"
            style={styles.cancel}
          >
            <Text style={[textStyles.body, { color: colors.textMuted }]}>Cancelar</Text>
          </Pressable>
          <SuperAdminBadge />
        </View>
        <Text accessibilityRole="header" style={[textStyles.display, { color: colors.text }]}>
          Novo Group<Text style={{ color: palette.coral[500] }}>·</Text>
        </Text>
        <TextField
          label="Nome do Group"
          value={name}
          onChangeText={(value) => {
            setName(value)
            setNameError(null)
          }}
          error={nameError}
          autoCapitalize="words"
          autoComplete="off"
        />
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <Text accessibilityRole="header" style={[styles.cardTitle, { color: colors.text }]}>
            Primeiro Owner{' '}
            <Text style={[styles.optional, { color: colors.textMuted }]}>· opcional agora</Text>
          </Text>
          <TextField
            label="E-mail"
            value={owner.email}
            onChangeText={(value) => editOwner('email', value)}
            error={errors.email}
            placeholder="producao@quartetoaurora.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
          />
          {withOwner && <ContactFields form={owner} errors={errors} onEdit={editOwner} />}
          <Text style={[styles.hint, { color: colors.textMuted }]}>
            {withOwner
              ? 'Nome e telefone só valem se a pessoa ainda não tem conta: ela recebe um convite e você recebe o link para repassar.'
              : 'Se o e-mail ainda não tem conta, a pessoa recebe um convite e você recebe o link para repassar.'}{' '}
            Depois do primeiro, o Group nunca fica sem Owner.
          </Text>
        </View>
        {create.error ? <Notice message={creationProblem(create.error)} /> : null}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
        <Button label="Criar Group" loading={create.isPending} onPress={submit} />
      </View>
    </KeyboardAvoidingView>
  )
}

/**
 * Why the Group was not created. Without an answer from the API it may have been, and nothing
 * deletes a Group: the list is checked before a second one is born.
 */
function creationProblem(error: unknown) {
  const answered =
    error instanceof ApiError && error.code !== 'NETWORK' && error.code !== 'INTERNAL_ERROR'
  if (answered) return errorMessage(error)
  return 'Não tivemos resposta. O Group pode ter sido criado: confira a lista antes de tentar de novo.'
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { paddingHorizontal: 20, gap: 16, paddingBottom: 24 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cancel: { minWidth: 72, height: spacing.touchTarget, justifyContent: 'center' },
  card: { borderRadius: 20, padding: 14, gap: 10 },
  cardTitle: { fontFamily: fonts.sans700, fontSize: 16 },
  optional: { fontFamily: fonts.sans400 },
  hint: { fontFamily: fonts.sans400, fontSize: 13, lineHeight: 19 },
  footer: { paddingHorizontal: 20, paddingTop: 8 },
})
