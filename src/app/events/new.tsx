import { useLocalSearchParams } from 'expo-router'

import { NewEventScreen } from '@/features/events'
import { RouteGroup } from '@/features/groups'

/**
 * "Novo Event" in the Group the Início shows: the "+" names it (`?groupId=`); the address typed by
 * hand, without one, opens it in the current Group.
 */
export default function NewEventRoute() {
  const { groupId } = useLocalSearchParams<{ groupId?: string }>()
  return <RouteGroup groupId={groupId}>{(id) => <NewEventScreen groupId={id} />}</RouteGroup>
}
