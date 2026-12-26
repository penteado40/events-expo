import { z } from 'zod'

/** An Activation link to pass on, as the events-api answers it (PROJ-177, PROJ-180). */
export const activationLinkSchema = z.object({ url: z.string(), expiresAt: z.string() })

export type ActivationLink = z.infer<typeof activationLinkSchema>

/**
 * Someone just added to a Group, as `POST /groups/:id/viewers` (events-api PROJ-177) and
 * `POST /groups/:id/owners` (PROJ-172) answer: the person now in it, and the Activation link only
 * when the email had no User yet (they were born a Pending user).
 */
export const addedPersonSchema = z
  .object({
    member: z.object({
      groupId: z.number().int(),
      role: z.enum(['OWNER', 'VIEWER']),
      user: z.object({
        id: z.number().int(),
        name: z.string(),
        email: z.string(),
        isPending: z.boolean(),
      }),
    }),
    activationLink: activationLinkSchema.nullable(),
  })
  .transform(({ member: { user }, activationLink }) => ({
    userId: user.id,
    name: user.name,
    email: user.email,
    isPending: user.isPending,
    activationLink,
  }))

export type AddedPerson = z.infer<typeof addedPersonSchema>
