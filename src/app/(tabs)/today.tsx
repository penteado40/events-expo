import { NowScreen } from '@/features/events'
import { GroupHome } from '@/features/groups'

/** Agora: the current Group's Event in progress, the ones in progress, or the next one the person goes to. */
export default function NowRoute() {
  return (
    <GroupHome>
      {({ group, switcher }) => <NowScreen groupId={group.id} groupSwitcher={switcher} />}
    </GroupHome>
  )
}
