import { z } from 'zod'

/**
 * A Team as `GET /groups/:id/teams` lists it (events-api PROJ-181), in the API's name order,
 * with who is in it (PROJ-183). Shared like the Group member (`group-member.ts`).
 */
const teamJsonSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  members: z.array(z.object({ userId: z.number().int() })),
})

/** A Team of the Group and who is in it, by User id. */
export type Team = { id: number; name: string; memberIds: number[] }

/** The one place the API's Team becomes the app's. */
function toTeam({ id, name, members }: z.infer<typeof teamJsonSchema>): Team {
  return { id, name, memberIds: members.map((m) => m.userId) }
}

export const teamSchema = teamJsonSchema.transform(toTeam)
