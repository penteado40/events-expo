import type { QueryClient } from '@tanstack/react-query'

import { useSession } from '@/shared/session'

import { resolveCurrentGroup } from './current-group'
import { useGroupChoice } from './group-choice-store'
import { groupsQueryKey } from './hooks/use-current-group'
import type { Group } from './schemas'

/**
 * Whether the Início has a saved version to open without a connection (ADR-0006): the person's
 * Groups and the Events of the one it would show.
 */
export function hasSavedHome(client: QueryClient) {
  const user = useSession.getState().session?.user
  const groups = client.getQueryData<Group[]>(groupsQueryKey)
  if (!user || !groups) return false
  const chosenId = useGroupChoice.getState().chosenBy[user.id] ?? null
  const group = resolveCurrentGroup(groups, chosenId, user)
  return group !== null && client.getQueryData(['groups', group.id, 'events']) !== undefined
}
