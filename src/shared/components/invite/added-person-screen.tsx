import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Button, Icon, Notice } from '@/shared/components/ui'
import type { AddedPerson } from '@/shared/domain/added-person'
import { firstName as firstNameOf } from '@/shared/domain/initials'
import { fonts, palette, useTheme } from '@/shared/theme'

import { ActivationLinkCard } from './activation-link-card'

type Props = {
  person: AddedPerson
  /** As typed: the WhatsApp conversation opens with it. */
  phone: string
  groupName: string
  /** Something about the adding that did not work, though the person is in the Group. */
  warning?: string
  onDone: () => void
}

/**
 * "está no Group" (D-Convite): with the Activation link to pass on when the email had no account,
 * or only the confirmation when it had. The link lives only in this screen, never on the device.
 */
export function AddedPersonScreen({ person, phone, groupName, warning, onDone }: Props) {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const firstName = firstNameOf(person.name)

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.body}>
        <View
          style={[
            styles.hero,
            {
              paddingTop: insets.top + 56,
              backgroundImage: `linear-gradient(160deg, ${palette.green[900]}, ${palette.green[500]})`,
            },
          ]}
        >
          <View style={styles.tick}>
            <Icon name="check" color={palette.green[700]} size={36} strokeWidth={2.4} />
          </View>
          <Text accessibilityRole="header" style={styles.heroTitle}>
            {firstName} está no Group
          </Text>
          <Text style={[styles.heroLine, { color: palette.green[100] }]}>
            {addedLine(person, firstName)}
          </Text>
        </View>
        <View style={styles.afterHero}>
          {person.activationLink && (
            <ActivationLinkCard
              link={person.activationLink}
              name={person.name}
              phone={phone}
              groupName={groupName}
            />
          )}
          {warning && <Notice message={warning} />}
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
        <Button label="Concluir" variant="link" onPress={onDone} />
      </View>
    </View>
  )
}

/**
 * Who was told what: a new email got the invitation (and the link is below); a Pending user who
 * already had a link got only the Group access email; an active User, only the notice.
 */
function addedLine({ activationLink, isPending, email }: AddedPerson, firstName: string) {
  if (activationLink) return `O convite foi para ${email}`
  if (isPending) {
    return `${firstName} ainda não ativou a conta: o aviso foi por e-mail. Se não chegar, gere um novo link na página da pessoa.`
  }
  return `${email} já tem conta: o aviso de que entrou vai por e-mail.`
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { paddingBottom: 24 },
  hero: {
    paddingHorizontal: 24,
    paddingBottom: 72,
    alignItems: 'center',
    gap: 12,
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 40,
  },
  tick: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { fontFamily: fonts.sans700, fontSize: 28, color: '#FFFFFF', textAlign: 'center' },
  heroLine: { fontFamily: fonts.sans400, fontSize: 15, textAlign: 'center' },
  afterHero: { marginTop: -50, paddingHorizontal: 16, gap: 14 },
  footer: { paddingHorizontal: 20, paddingTop: 8 },
})
