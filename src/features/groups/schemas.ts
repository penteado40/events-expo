import { z } from 'zod'

/** A Group as `GET /groups` lists it (events-api PROJ-168). */
export const groupSchema = z.object({ id: z.number().int(), name: z.string() })

export type Group = z.infer<typeof groupSchema>

export { groupMemberSchema, type GroupMember } from '@/shared/domain/group-member'
export { teamSchema, type Team } from '@/shared/domain/team'
export {
  activationLinkSchema,
  addedPersonSchema as addedViewerSchema,
  type ActivationLink,
  type AddedPerson as AddedViewer,
} from '@/shared/domain/added-person'
