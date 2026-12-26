import { useMutation, useQueryClient } from '@tanstack/react-query'

import { groupsRepository, type ActivationLink, type AddedViewer, type NewViewer } from '../api'
import type { TeamRef } from '../people-and-teams'
import { groupMembersQueryKey, groupTeamsQueryKey } from './use-group-people'

/** The person added, now in the Group, and the names of the chosen Teams they could not be put in. */
export type AddViewerResult = AddedViewer & { failedTeams: string[] }

/** Reloads who is in the Group and in its Teams after a write. */
export function useRefreshPeople(groupId: number) {
  const client = useQueryClient()
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: groupMembersQueryKey(groupId) }),
      client.invalidateQueries({ queryKey: groupTeamsQueryKey(groupId) }),
    ])
}

/**
 * Adds a person as a Viewer (PROJ-177), then puts them in the chosen Teams, one call
 * each (PROJ-183): the API's adding takes no Teams. A Team that fails does not undo the adding.
 */
export function useAddViewer(groupId: number) {
  const refresh = useRefreshPeople(groupId)
  return useMutation<AddViewerResult, unknown, { viewer: NewViewer; teams: TeamRef[] }>({
    mutationFn: async ({ viewer, teams }) => {
      const added = await groupsRepository.addViewer(groupId, viewer)
      const results = await Promise.allSettled(
        teams.map(({ id }) => groupsRepository.addTeamMember(groupId, id, added.userId)),
      )
      // By name, as chosen: a Team deleted meanwhile is gone from the reloaded Teams.
      const failedTeams = teams.filter((_, i) => results[i].status === 'rejected')
      return { ...added, failedTeams: failedTeams.map((team) => team.name) }
    },
    onSettled: refresh,
  })
}

/** A new Activation link for a pending Group member (PROJ-180); the previous one stops working. */
export function useReissueActivationLink(groupId: number) {
  return useMutation<ActivationLink, unknown, number>({
    mutationFn: (userId) => groupsRepository.reissueActivationLink(groupId, userId),
    // The link gives access: it leaves memory with the screen that shows it.
    gcTime: 0,
  })
}

/**
 * Takes a Viewer out of the Group (PROJ-179), then reloads the people without waiting: the reload
 * drops them from the list, so the screen showing them must leave on its own (`mutateAsync`).
 */
export function useRemoveViewer(groupId: number) {
  const refresh = useRefreshPeople(groupId)
  return useMutation<void, unknown, number>({
    mutationFn: (userId) => groupsRepository.removeViewer(groupId, userId),
    onSuccess: () => {
      void refresh()
    },
  })
}
