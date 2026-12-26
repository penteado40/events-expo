import { z } from 'zod'

import {
  identityOf,
  mockBackend,
  sessionEmail,
  type GetEmail,
  type MockBackend,
} from '@/shared/mock-backend'

import type { AdminRepository } from './repository'
import { addedPersonSchema, groupMemberSchema, platformGroupSchema } from './schemas'

type Options = { getEmail?: GetEmail; backend?: MockBackend }

/** AdminRepository over the shared mock backend (ADR-0002), answers validated like HTTP's. */
export function createMockAdminRepository({
  getEmail = sessionEmail,
  backend = mockBackend,
}: Options = {}): AdminRepository {
  return {
    listGroups: async () =>
      z.array(platformGroupSchema).parse(await backend.groups(await identityOf(getEmail))),
    createGroup: async (name) =>
      platformGroupSchema.parse(await backend.createGroup(await identityOf(getEmail), { name })),
    listMembers: async (groupId) =>
      z
        .array(groupMemberSchema)
        .parse(await backend.groupMembers(await identityOf(getEmail), groupId)),
    addOwner: async (groupId, person) =>
      addedPersonSchema.parse(await backend.addOwner(await identityOf(getEmail), groupId, person)),
    promoteToOwner: async (groupId, userId) => {
      await backend.promoteToOwner(await identityOf(getEmail), groupId, userId)
    },
    demoteOwner: async (groupId, userId) => {
      await backend.demoteOwner(await identityOf(getEmail), groupId, userId)
    },
  }
}
