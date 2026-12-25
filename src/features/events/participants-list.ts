import type { GroupMember } from '@/shared/domain/group-member'
import type { Team } from '@/shared/domain/team'

import type { Participant } from './schemas'

/**
 * What the Participants are called. Of a Finished event the app knows who was on the list, not who
 * was there: it says "na lista", never that someone went.
 */
export const participantsWords = (finished: boolean) =>
  finished
    ? {
        title: 'Participants',
        count: (going: number, group: number) => `${going} de ${group} do Group na lista`,
        howToMark:
          'A lista nasceu copiada do Group ou dos Teams. Marque quem fica na lista e desmarque quem sai.',
        wholeTeam: (team: string) => `${team}, todos na lista`,
        empty: 'Ninguém na lista deste Event',
        notGoing: 'fora da lista',
      }
    : {
        title: 'Quem vai',
        count: (going: number, group: number) => `${going} de ${group} do Group vão`,
        howToMark:
          'A lista nasceu copiada do Group ou dos Teams. Marque quem vai e desmarque quem não vai.',
        wholeTeam: (team: string) => `${team}, todos vão`,
        empty: 'Ninguém vai a este Event ainda.',
        notGoing: 'não vai',
      }

/** A person on the Participants screen (D-Participants). */
export type ParticipantRow = {
  userId: number
  name: string
  going: boolean
  /** Under the name: their Teams, "Owner" and "não vai" ("fora da lista"): "Produção · Owner". */
  detail: string
  /** Their first Team, which colors the avatar; none for someone in no Team. */
  firstTeamId: number | null
}

/** "Marcar Team": a Team and who of it marking it would add, none once all of them go. */
export type TeamShortcut = { id: number; name: string; missing: number[] }

export type ParticipantsList = {
  rows: ParticipantRow[]
  /** "20 de 30": the Group members who go, out of all of them. */
  count: { going: number; group: number }
  shortcuts: TeamShortcut[]
}

/**
 * The Participants screen from three lists of the API: the Group members, the Teams and who goes.
 * Who edits sees the whole Group, each marked going or not, and a shortcut per Team; who only reads
 * sees who goes. A Team counts only who is still a Group member; a Participant no longer in the
 * Group is still listed, with no detail.
 */
export function participantsList(
  members: GroupMember[],
  teams: Team[],
  participants: Participant[],
  { editable, finished = false }: { editable: boolean; finished?: boolean },
): ParticipantsList {
  const goingIds = new Set(participants.map((p) => p.userId))
  const memberIds = new Set(members.map((m) => m.userId))
  const people: { userId: number; name: string; role: GroupMember['role'] | null }[] = [
    ...members.map(({ userId, name, role }) => ({ userId, name, role })),
    ...participants
      .filter((p) => !memberIds.has(p.userId))
      .map(({ userId, name }) => ({ userId, name, role: null })),
  ]

  const rows = people
    .filter((person) => editable || goingIds.has(person.userId))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    .map(({ userId, name, role }): ParticipantRow => {
      const going = goingIds.has(userId)
      const own = role === null ? [] : teams.filter((t) => t.memberIds.includes(userId))
      const detail = [
        own.map((t) => t.name).join(', '),
        role === 'OWNER' ? 'Owner' : '',
        going ? '' : participantsWords(finished).notGoing,
      ]
        .filter(Boolean)
        .join(' · ')
      return { userId, name, going, detail, firstTeamId: own[0]?.id ?? null }
    })

  const shortcuts = teams.map(({ id, name, memberIds: inTeam }) => ({
    id,
    name,
    missing: inTeam.filter((userId) => memberIds.has(userId) && !goingIds.has(userId)),
  }))
  const going = members.filter((m) => goingIds.has(m.userId)).length

  return { rows, count: { going, group: members.length }, shortcuts }
}
