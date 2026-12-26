/**
 * The Groups `GET /groups` lists for the requester: read by the groups feature, reloaded by the
 * admin one when it creates a Group.
 */
export const groupsQueryKey = ['groups'] as const

/**
 * The cache keys of a Group's members and Teams, read by the groups feature and by the events
 * feature (choosing Participants) over the same routes: one key, so both share one cache and a
 * Team write refreshes both.
 */
export const groupMembersQueryKey = (groupId: number) => ['groups', groupId, 'members'] as const
export const groupTeamsQueryKey = (groupId: number) => ['groups', groupId, 'teams'] as const
