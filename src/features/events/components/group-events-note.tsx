import type { ReactNode } from 'react'

import type { GroupRole } from '@/shared/domain/group-role'

import { groupEventsNote } from '../group-events-note'
import { useGroupEvents } from '../hooks/use-group-events'

type Props = {
  groupId: number
  role: GroupRole
  /** Renders with the note, or with null while the Events load, fail, or leave nothing to say. */
  children: (note: string | null) => ReactNode
}

/** What lies ahead in a Group, for the "Seus Groups" sheet (D-TrocarGroup): "4 Events próximos". */
export function GroupEventsNote({ groupId, role, children }: Props) {
  const events = useGroupEvents(groupId)
  return children(events.data ? groupEventsNote(events.data, role, new Date()) : null)
}
