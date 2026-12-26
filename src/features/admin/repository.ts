import type { NewPerson } from '@/shared/domain/person-form'

import type { AddedPerson, GroupMember, PlatformGroup } from './schemas'

/**
 * The platform as the Super admin runs it: the events-api's `groups` routes only they may write.
 * For anyone else each write is `FORBIDDEN` (a Group member) or `NOT_FOUND` (outside the Group).
 */
export interface AdminRepository {
  /** Every Group of the platform, by name (PROJ-168). */
  listGroups(): Promise<PlatformGroup[]>
  /** Creates a Group (PROJ-168), with nobody in it. The name is trimmed, 1 to 100 characters. */
  createGroup(name: string): Promise<PlatformGroup>
  /** Who is in the Group, Owners and Viewers. */
  listMembers(groupId: number): Promise<GroupMember[]>
  /**
   * Adds a person as an Owner by email (PROJ-172): a new email becomes a Pending user and the
   * answer carries their Activation link. `ALREADY_A_GROUP_MEMBER` for a Viewer too (promote them);
   * `SUPER_ADMIN_NOT_A_GROUP_MEMBER`.
   */
  addOwner(groupId: number, person: NewPerson): Promise<AddedPerson>
  /** Makes a Viewer an Owner (PROJ-175); an Owner stays one. `NOT_FOUND` for a non-member. */
  promoteToOwner(groupId: number, userId: number): Promise<void>
  /**
   * Makes an Owner a Viewer (PROJ-175), never the last one: `LAST_OWNER`. `NOT_FOUND` for someone
   * who is not an Owner of the Group.
   */
  demoteOwner(groupId: number, userId: number): Promise<void>
}
