import { z } from 'zod'

import { apiClient } from '@/shared/lib/api-client'
import type { HttpClient } from '@/shared/lib/http'
import { selectRepository } from '@/shared/lib/select-repository'

import { createMockAdminRepository } from './mock'
import type { AdminRepository } from './repository'
import { addedPersonSchema, groupMemberSchema, platformGroupSchema } from './schemas'

export type { AdminRepository } from './repository'
export type { AddedPerson, GroupMember, PlatformGroup } from './schemas'

export function createHttpAdminRepository(http: HttpClient): AdminRepository {
  return {
    listGroups: () => http.get('/groups', { schema: z.array(platformGroupSchema) }),
    createGroup: (name) => http.post('/groups', { body: { name }, schema: platformGroupSchema }),
    listMembers: (groupId) =>
      http.get(`/groups/${groupId}/members`, { schema: z.array(groupMemberSchema) }),
    addOwner: (groupId, person) =>
      http.post(`/groups/${groupId}/owners`, { body: person, schema: addedPersonSchema }),
    promoteToOwner: (groupId, userId) =>
      http.send('POST', `/groups/${groupId}/members/${userId}/promote`),
    demoteOwner: (groupId, userId) =>
      http.send('POST', `/groups/${groupId}/owners/${userId}/demote`),
  }
}

/** The feature's only door to its data. */
export const adminRepository = selectRepository<AdminRepository>('admin', {
  http: createHttpAdminRepository(apiClient),
  mock: createMockAdminRepository(),
})
