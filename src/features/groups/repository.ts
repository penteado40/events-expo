import type { NewPerson } from '@/shared/domain/person-form'

import type { ActivationLink, AddedViewer, Group, GroupMember, Team } from './schemas'

/** Who to add as a Viewer. Name and phone are used only when the email has no User yet. */
export type NewViewer = NewPerson

/** Mirrors the events-api's `groups` module. */
export interface GroupsRepository {
  /** The Groups the User is a Group member of (every Group for the Super admin), by name. */
  list(): Promise<Group[]>
  /** Who is in the Group. `NOT_FOUND` for anyone outside it. */
  listMembers(groupId: number): Promise<GroupMember[]>
  /** The Group's Teams by name. `NOT_FOUND` for anyone outside it. */
  listTeams(groupId: number): Promise<Team[]>
  /**
   * Adds a person as a Viewer by email (PROJ-177): a new email becomes a Pending user and the
   * answer carries their Activation link. `ALREADY_A_GROUP_MEMBER`, `SUPER_ADMIN_NOT_A_GROUP_MEMBER`;
   * `FORBIDDEN` for a Viewer.
   */
  addViewer(groupId: number, person: NewViewer): Promise<AddedViewer>
  /**
   * A new Activation link for a pending Group member (PROJ-180); the previous one stops working.
   * `USER_ALREADY_ACTIVE` for someone who already signed in; `FORBIDDEN` for a Viewer.
   */
  reissueActivationLink(groupId: number, userId: number): Promise<ActivationLink>
  /** Takes a Viewer out of the Group (PROJ-179). `NOT_FOUND` for an Owner; `FORBIDDEN` for a Viewer. */
  removeViewer(groupId: number, userId: number): Promise<void>
  /**
   * Creates a Team (PROJ-181), with nobody in it yet. The name is trimmed, 1 to 100 characters,
   * unique in the Group in any case: `TEAM_NAME_TAKEN`; `VALIDATION_ERROR`; `FORBIDDEN` for a Viewer.
   */
  createTeam(groupId: number, name: string): Promise<Team>
  /** Renames a Team (PROJ-181), as `createTeam` checks the name. `NOT_FOUND` for another Group's. */
  renameTeam(groupId: number, teamId: number, name: string): Promise<Team>
  /** Deletes a Team (PROJ-181); its people stay in the Group. `FORBIDDEN` for a Viewer. */
  deleteTeam(groupId: number, teamId: number): Promise<void>
  /**
   * Puts a Group member in a Team (PROJ-183); already there, nothing changes. `NOT_FOUND` for
   * someone who is not a Group member; `FORBIDDEN` for a Viewer.
   */
  addTeamMember(groupId: number, teamId: number, userId: number): Promise<void>
  /**
   * Takes a person out of a Team (PROJ-183); they stay in the Group. `NOT_FOUND` for someone not
   * in it; `FORBIDDEN` for a Viewer.
   */
  removeTeamMember(groupId: number, teamId: number, userId: number): Promise<void>
}
