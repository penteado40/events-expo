import { Redirect } from 'expo-router'
import type { ReactNode } from 'react'

import { useCurrentGroup } from '../hooks/use-current-group'

type Props = {
  /** The route's `?groupId=`, as the address carries it. */
  groupId?: string
  children: (groupId: number) => ReactNode
}

/**
 * The Group a route opens in: the one its `?groupId=` names or, when the address names none (typed
 * by hand), the one the Início shows. Nothing while that is still loading; back to the Início when
 * the `groupId` is broken or there is no Group to open it in.
 */
export function RouteGroup({ groupId, children }: Props) {
  if (groupId === undefined) return <CurrentGroupRoute>{children}</CurrentGroupRoute>
  const id = Number(groupId)
  if (!groupId || !Number.isInteger(id) || id <= 0) return <Redirect href="/" />
  return children(id)
}

function CurrentGroupRoute({ children }: Pick<Props, 'children'>) {
  const { loading, group } = useCurrentGroup()
  // Waits for the remembered choice too, so the screen never opens in another Group first.
  if (loading) return null
  if (group) return children(group.id)
  return <Redirect href="/" />
}
