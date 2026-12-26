import { NowScreen } from '@/features/events'
import { GroupHome } from '@/features/groups'
import { useIsTabSelected } from '@/shared/lib/use-is-tab-selected'

/** Agora: the current Group's Event in progress, the ones in progress, or the next one the person goes to. */
export default function NowRoute() {
  const selected = useIsTabSelected()
  return (
    <GroupHome>{({ group }) => <NowScreen groupId={group.id} selected={selected} />}</GroupHome>
  )
}
