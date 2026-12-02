import { seesDrafts, type GroupRole } from '@/shared/domain/group-role'
import { isFinished } from '@/shared/domain/local-dates'
import { plural } from '@/shared/domain/plural'

import type { Event } from './schemas'

/**
 * What lies ahead in a Group, beside the person's role in the "Seus Groups" sheet
 * (D-TrocarGroup): the published Events not yet over nor Cancelled, "4 Events próximos"; with none,
 * for whoever sees Drafts, the open Drafts, "1 Event em rascunho"; else nothing.
 */
export function groupEventsNote(events: Event[], role: GroupRole, now: Date): string | null {
  const ahead = events.filter((e) => !e.cancelled && !isFinished(e.period, now))
  const published = ahead.filter((e) => e.state === 'PUBLISHED').length
  if (published > 0) return plural(published, 'Event próximo', 'Events próximos')
  const drafts = seesDrafts(role) ? ahead.filter((e) => e.state === 'DRAFT').length : 0
  return drafts > 0 ? plural(drafts, 'Event em rascunho', 'Events em rascunho') : null
}
