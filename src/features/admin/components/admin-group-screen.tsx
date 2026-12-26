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
import {
  Avatar,
  BackButton,
  Badge,
  ErrorState,
  ListSkeleton,
  Notice,
  QueryNotice,
} from '@/shared/components/ui'
import { autoTone } from '@/shared/domain/auto-tone'
import { plural } from '@/shared/domain/plural'
import { errorMessage, loadErrorMessage } from '@/shared/lib/api-error'
import { fonts, palette, textStyles, useTheme } from '@/shared/theme'

import type { AddedPerson, GroupMember } from '../api'
import {
  useDemoteOwner,
  usePlatformGroupMembers,
  usePlatformGroups,
} from '../hooks/use-platform-groups'
import { backToGroups } from '../back-to-groups'
import { AdminHeader, SuperAdminBadge } from './admin-header'
import { DefineOwner, type OwnerAttempt } from './define-owner'

type Props = {
  groupId: number
  /** The first Owner "Novo Group" could not add: the Group is there, only the Owner is retried. */
  failedOwner?: OwnerAttempt
}

const WITHOUT_OWNER =
  'Este Group está sem Owner. Ninguém consegue montar Events nem cuidar das pessoas até alguém virar Owner.'
const CREATED = 'O Group foi criado, mas o Owner não foi definido.'
const CREATED_WITHOUT_OWNER =
  'O Group foi criado, mas ainda está sem Owner. Confira os dados abaixo e tente de novo.'

/**
 * A Group as the Super admin sees it (D-AdminGroup, PROJ-221): its Owners, each with "Rebaixar",
 * "Definir Owner pelo e-mail" and the rule of the last one, which the API keeps. An Owner opens
 * their page, where a pending one gets a new Activation link.
 */
export function AdminGroupScreen({ groupId, failedOwner }: Props) {
  const [added, setAdded] = useState<{ person: AddedPerson; phone: string } | null>(null)
  // Until an Owner comes in: then the attempt that failed is over.
  const [failed, setFailed] = useState(failedOwner)
  const { colors, badge } = useTheme()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const groups = usePlatformGroups()
  const members = usePlatformGroupMembers(groupId)
  const demote = useDemoteOwner(groupId)
  const name = groups.data?.find((g) => g.id === groupId)?.name ?? 'Group'
  const owners = members.data?.filter((m) => m.role === 'OWNER') ?? []
  const gold = badge('gold')

  if (added) {
    return <AddedPersonScreen {...added} groupName={name} onDone={() => setAdded(null)} />
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.screen, { backgroundColor: colors.bg }]}
    >
      <AdminHeader
        title={name}
        subtitle={members.data && plural(members.data.length, 'pessoa', 'pessoas')}
        left={<BackButton onDark onPress={() => backToGroups(router)} />}
        right={<SuperAdminBadge />}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.body, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}
      >
        <QueryNotice query={members} />
        {members.isPending ? (
          <ListSkeleton />
        ) : !members.data ? (
          <>
            {failed && <Notice message={CREATED} />}
            <ErrorState
              message={loadErrorMessage(members.error)}
              onRetry={() => members.refetch()}
            />
          </>
        ) : (
          <>
            <Text accessibilityRole="header" style={[styles.section, { color: colors.text }]}>
              Owners · a produção
            </Text>
            {owners.length > 0 ? (
              <View style={[styles.card, { backgroundColor: colors.surface }]}>
                {owners.map((owner, index) => (
                  <OwnerRow
                    key={owner.userId}
                    owner={owner}
                    last={index === owners.length - 1}
                    disabled={demote.isPending}
                    onOpen={() => router.push(`/groups/${groupId}/people/${owner.userId}`)}
                    onDemote={() => demote.mutate(owner.userId)}
                  />
                ))}
              </View>
            ) : (
              <Notice
                alert={failed !== undefined}
                message={failed ? CREATED_WITHOUT_OWNER : WITHOUT_OWNER}
              />
            )}
            {demote.error ? <Notice message={errorMessage(demote.error)} /> : null}
            <DefineOwner
              groupId={groupId}
              members={members.data}
              failed={failed}
              onDefine={demote.reset}
              onAdded={(person, phone) => {
                setFailed(undefined)
                setAdded({ person, phone })
              }}
            />
            {owners.length > 0 && (
              <Text style={[styles.rule, { backgroundColor: gold.bg, color: gold.text }]}>
                O último Owner não pode ser rebaixado nem sair: defina outro antes.
              </Text>
            )}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

function OwnerRow({
  owner,
  last,
  disabled,
  onOpen,
  onDemote,
}: {
  owner: GroupMember
  last: boolean
  disabled: boolean
  onOpen: () => void
  onDemote: () => void
}) {
  const { colors } = useTheme()
  return (
    <View
      style={[styles.row, !last && { borderBottomWidth: 1, borderBottomColor: colors.divider }]}
    >
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={owner.isPending ? `${owner.name}, convite pendente` : owner.name}
        style={({ pressed }) => [styles.person, pressed && { opacity: 0.75 }]}
      >
        <Avatar
          name={owner.name}
          background={palette[autoTone(owner.userId)][100]}
          color={palette.gray[900]}
        />
        <View style={styles.names}>
          <Text style={[styles.name, { color: colors.text }]}>{owner.name}</Text>
          <Text style={[styles.email, { color: colors.textMuted }]}>{owner.email}</Text>
          {owner.isPending && <Badge label="Convite pendente" tone="gold" />}
        </View>
      </Pressable>
      <Pressable
        onPress={onDemote}
        disabled={disabled}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={`Rebaixar ${owner.name}`}
        accessibilityState={{ disabled }}
        style={({ pressed }) => [
          styles.demote,
          { borderColor: colors.border, opacity: pressed || disabled ? 0.6 : 1 },
        ]}
      >
        <Text style={[styles.demoteLabel, { color: colors.text }]}>Rebaixar</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { paddingTop: 16, paddingHorizontal: 20, gap: 12 },
  section: { ...textStyles.cardTitle, fontFamily: fonts.sans700 },
  card: { borderRadius: 20, paddingHorizontal: 14, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  person: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  names: { flex: 1, gap: 2 },
  name: { fontFamily: fonts.sans600, fontSize: 15 },
  email: { fontFamily: fonts.sans400, fontSize: 12 },
  demote: {
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  demoteLabel: { fontFamily: fonts.sans600, fontSize: 13 },
  rule: {
    fontFamily: fonts.sans400,
    fontSize: 13,
    lineHeight: 19,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    overflow: 'hidden',
  },
})
