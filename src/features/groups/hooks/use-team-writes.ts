import { useMutation, useQueryClient } from '@tanstack/react-query'

import { groupsRepository, type Team } from '../api'
import { groupTeamsQueryKey } from './use-group-people'
import { useRefreshPeople } from './use-people-writes'

/** Reloads the Group's Teams after a write, so every count and chip follows. */
function useRefreshTeams(groupId: number) {
  const client = useQueryClient()
  return () => client.invalidateQueries({ queryKey: groupTeamsQueryKey(groupId) })
}

/**
 * Creates a Team by name (PROJ-181), with nobody in it yet. Done once the Teams reloaded, so the
 * Team's screen, opened next, finds it instead of "Este Team não existe mais".
 */
export function useCreateTeam(groupId: number) {
  const refresh = useRefreshTeams(groupId)
  return useMutation<Team, unknown, string>({
    mutationFn: (name) => groupsRepository.createTeam(groupId, name),
    onSuccess: refresh,
  })
}

/** Renames a Team (PROJ-181), done once the Teams reloaded, so the new name shows as it closes. */
export function useRenameTeam(groupId: number, teamId: number) {
  const refresh = useRefreshTeams(groupId)
  return useMutation<Team, unknown, string>({
    mutationFn: (name) => groupsRepository.renameTeam(groupId, teamId, name),
    onSuccess: refresh,
  })
}

/**
 * Deletes a Team (PROJ-181), then reloads the Teams without waiting: the reload drops it, so the
 * screen showing it must leave on its own (`mutateAsync`).
 */
export function useDeleteTeam(groupId: number, teamId: number) {
  const refresh = useRefreshTeams(groupId)
  return useMutation<void, unknown, void>({
    mutationFn: () => groupsRepository.deleteTeam(groupId, teamId),
    onSuccess: () => {
      void refresh()
    },
  })
}

/**
 * Puts a Group member in the Team, or takes them out (PROJ-183), done once the people and the Teams
 * reloaded. A failure reloads them too, since a `NOT_FOUND` means someone else changed the Group or
 * the Team meanwhile, but without waiting: offline, the reload would hold the error back.
 */
export function useTeamMembership(groupId: number, teamId: number) {
  const refresh = useRefreshPeople(groupId)
  const reload = {
    onSuccess: refresh,
    onError: () => {
      void refresh()
    },
  }
  const add = useMutation<void, unknown, number>({
    mutationFn: (userId) => groupsRepository.addTeamMember(groupId, teamId, userId),
    ...reload,
  })
  const remove = useMutation<void, unknown, number>({
    mutationFn: (userId) => groupsRepository.removeTeamMember(groupId, teamId, userId),
    ...reload,
  })
  return { add, remove }
}
