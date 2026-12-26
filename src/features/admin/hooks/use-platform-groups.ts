import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { NewPerson } from '@/shared/domain/person-form'
import { groupMembersQueryKey, groupsQueryKey } from '@/shared/lib/group-query-keys'

import { adminRepository, type AddedPerson, type PlatformGroup } from '../api'

/** Under its own root: this list, with its counts, is not among the reads kept on the device. */
export const platformGroupsQueryKey = ['admin', 'groups'] as const

/** Every Group of the platform. */
export function usePlatformGroups() {
  return useQuery({ queryKey: platformGroupsQueryKey, queryFn: () => adminRepository.listGroups() })
}

/** Who is in a Group of the platform, in the cache the other features read members from. */
export function usePlatformGroupMembers(groupId: number) {
  return useQuery({
    queryKey: groupMembersQueryKey(groupId),
    queryFn: () => adminRepository.listMembers(groupId),
  })
}

/** Reloads who is in the Group, and the platform's counts, after a write. */
function useRefreshGroup(groupId: number) {
  const client = useQueryClient()
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: groupMembersQueryKey(groupId) }),
      client.invalidateQueries({ queryKey: platformGroupsQueryKey }),
    ])
}

/**
 * Makes an Owner a Viewer. The members reload whatever the answer: a refusal (`LAST_OWNER`) may
 * mean the Owners on screen are no longer the Group's.
 */
export function useDemoteOwner(groupId: number) {
  const refresh = useRefreshGroup(groupId)
  return useMutation<void, unknown, number>({
    mutationFn: (userId) => adminRepository.demoteOwner(groupId, userId),
    onSettled: refresh,
  })
}

/** Makes a Viewer an Owner, done once the members reloaded, so they show among the Owners. */
export function usePromoteToOwner(groupId: number) {
  const refresh = useRefreshGroup(groupId)
  return useMutation<void, unknown, number>({
    mutationFn: (userId) => adminRepository.promoteToOwner(groupId, userId),
    onSettled: refresh,
  })
}

/**
 * Adds an Owner from outside the Group. The answer may carry their Activation link, which gives
 * access: `gcTime: 0` drops it from memory with the screen, and it is never cached on the device.
 */
export function useAddOwner(groupId: number) {
  const refresh = useRefreshGroup(groupId)
  return useMutation<AddedPerson, unknown, NewPerson>({
    mutationFn: (person) => adminRepository.addOwner(groupId, person),
    gcTime: 0,
    onSettled: () => {
      void refresh()
    },
  })
}

/** The Group created and, when an Owner was asked for, who came in or why they did not. */
export type CreateGroupResult = {
  group: PlatformGroup
  added: AddedPerson | null
  ownerError: unknown
}

/**
 * Creates a Group and then, in a second call, its first Owner. The Owner failing does not undo the
 * Group, so it is part of the result, not an error: trying again must never create the Group twice.
 */
export function useCreateGroup() {
  const client = useQueryClient()
  return useMutation<CreateGroupResult, unknown, { name: string; owner: NewPerson | null }>({
    mutationFn: async ({ name, owner }) => {
      const group = await adminRepository.createGroup(name)
      if (!owner) return { group, added: null, ownerError: null }
      try {
        const added = await adminRepository.addOwner(group.id, owner)
        return { group, added, ownerError: null }
      } catch (ownerError) {
        return { group, added: null, ownerError }
      }
    },
    gcTime: 0,
    onSuccess: ({ group }) => {
      // Its name is known at once, for the Group's screen that opens next.
      client.setQueryData<PlatformGroup[]>(platformGroupsQueryKey, (groups) =>
        groups ? [...groups, group] : groups,
      )
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: platformGroupsQueryKey })
      // The page of a person finds their Group here. Only the list: `exact` spares what is under it.
      void client.invalidateQueries({ queryKey: groupsQueryKey, exact: true })
    },
  })
}
