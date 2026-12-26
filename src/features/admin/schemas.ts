import { z } from 'zod'

/** A Group of the platform as `GET /groups` and `POST /groups` answer it (events-api PROJ-168). */
export const platformGroupSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  createdAt: z.string(),
  /**
   * How many Owners and people (Owners included) are in it, only in `GET /groups`. Left out by an
   * events-api that does not count them yet: unknown, never zero.
   */
  ownerCount: z.number().int().optional(),
  memberCount: z.number().int().optional(),
})

export type PlatformGroup = z.infer<typeof platformGroupSchema>

export { addedPersonSchema, type AddedPerson } from '@/shared/domain/added-person'
export { groupMemberSchema, type GroupMember } from '@/shared/domain/group-member'
