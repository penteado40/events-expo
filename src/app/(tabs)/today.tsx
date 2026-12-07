import { TodayScreen } from '@/features/events'
import { GroupHome } from '@/features/groups'

/** Hoje: the Timeline of the current Group's Event in progress, or the next one the person goes to. */
export default function TodayRoute() {
  return <GroupHome>{({ group }) => <TodayScreen groupId={group.id} />}</GroupHome>
}
