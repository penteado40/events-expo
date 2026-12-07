import { Redirect } from 'expo-router'
import type { ReactNode } from 'react'

import { useCurrentGroup } from '../hooks/use-current-group'

type Props = {
  /** The route's `?groupId=`, as the address carries it. */
  groupId?: string
  children: (groupId: number) => ReactNode
}

/**
 * The Group a screen opened by address belongs to: the one `?groupId=` names or, when the address
 * names none (typed or pasted by hand), the one the Início shows. Nothing while the Groups load;
 * back to the Início when the address is broken or there is no Group to open it in.
 */
export function GroupFromLink({ groupId, children }: Props) {
  if (groupId === undefined) return <CurrentGroupScreen>{children}</CurrentGroupScreen>
  const id = Number(groupId)
  if (!groupId || !Number.isInteger(id) || id <= 0) return <Redirect href="/" />
  return children(id)
}

function CurrentGroupScreen({ children }: Pick<Props, 'children'>) {
  const { loading, group } = useCurrentGroup()
  if (group) return children(group.id)
  if (loading) return null
  return <Redirect href="/" />
}
