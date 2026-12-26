import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import {
  Badge,
  ErrorState,
  Icon,
  ListSkeleton,
  ProfileButton,
  QueryNotice,
} from '@/shared/components/ui'
import { autoTone } from '@/shared/domain/auto-tone'
import { initials } from '@/shared/domain/initials'
import { loadErrorMessage } from '@/shared/lib/api-error'
import { fonts, palette, textStyles, useTheme } from '@/shared/theme'

import type { PlatformGroup } from '../api'
import { groupLine } from '../group-line'
import { usePlatformGroups } from '../hooks/use-platform-groups'
import { AdminHeader, SuperAdminBadge } from './admin-header'

/** The platform's Groups (D-AdminGroups, PROJ-221): where the Super admin lands, with no tab bar. */
export function AdminGroupsScreen() {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const groups = usePlatformGroups()
  const [refreshing, setRefreshing] = useState(false)
  const refresh = async () => {
    setRefreshing(true)
    await groups.refetch()
    setRefreshing(false)
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <AdminHeader
        gap={12}
        title="Groups"
        subtitle={groups.data && `${groups.data.length} na plataforma`}
        left={
          <View style={styles.who}>
            <ProfileButton />
            <SuperAdminBadge />
          </View>
        }
        right={
          <Pressable
            onPress={() => router.push('/admin/groups/new')}
            hitSlop={2}
            accessibilityRole="button"
            accessibilityLabel="+ Group"
            style={({ pressed }) => [styles.create, pressed && { opacity: 0.75 }]}
          >
            <Text style={styles.createLabel}>+ Group</Text>
          </Pressable>
        }
      />
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        contentContainerStyle={[styles.list, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}
      >
        <QueryNotice query={groups} />
        {groups.isPending ? (
          <ListSkeleton />
        ) : !groups.data ? (
          <ErrorState message={loadErrorMessage(groups.error)} onRetry={() => groups.refetch()} />
        ) : groups.data.length === 0 ? (
          <Text style={[textStyles.body, styles.empty, { color: colors.textMuted }]}>
            Nenhum Group na plataforma ainda.
          </Text>
        ) : (
          groups.data.map((group) => (
            <GroupCard
              key={group.id}
              group={group}
              onPress={() => router.push(`/admin/groups/${group.id}`)}
            />
          ))
        )}
      </ScrollView>
    </View>
  )
}

function GroupCard({ group, onPress }: { group: PlatformGroup; onPress: () => void }) {
  const { colors } = useTheme()
  const { text, withoutOwner } = groupLine(group, new Date())
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[group.name, text, withoutOwner && 'sem Owner']
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.surface, opacity: pressed ? 0.75 : 1 },
      ]}
    >
      <View
        style={[
          styles.mark,
          { backgroundColor: withoutOwner ? colors.divider : palette[autoTone(group.id)][700] },
        ]}
      >
        <Text style={[styles.markLabel, { color: withoutOwner ? colors.textMuted : '#FFFFFF' }]}>
          {initials(group.name)}
        </Text>
      </View>
      <View style={styles.text}>
        <Text style={[styles.name, { color: colors.text }]}>{group.name}</Text>
        {text !== null && (
          <Text style={[textStyles.caption, { color: colors.textMuted }]}>{text}</Text>
        )}
      </View>
      {withoutOwner && <Badge label="Sem Owner" tone="gold" />}
      <Icon name="chevronRight" color={colors.textMuted} size={18} strokeWidth={2} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  create: {
    height: 40,
    borderRadius: 20,
    paddingHorizontal: 14,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
  },
  createLabel: { fontFamily: fonts.sans700, fontSize: 14, color: palette.blue[700] },
  list: { paddingTop: 16, paddingHorizontal: 20, gap: 10 },
  empty: { textAlign: 'center', paddingTop: 24 },
  card: {
    borderRadius: 20,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  mark: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markLabel: { fontFamily: fonts.sans700, fontSize: 16 },
  text: { flex: 1 },
  name: { fontFamily: fonts.sans700, fontSize: 17 },
})
