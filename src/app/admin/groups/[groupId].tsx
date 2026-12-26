import { useLocalSearchParams } from 'expo-router'

import { AdminGroupScreen } from '@/features/admin'

/** A Group of the platform, for the Super admin. */
export default function AdminGroupRoute() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>()
  return <AdminGroupScreen groupId={Number(groupId)} />
}
