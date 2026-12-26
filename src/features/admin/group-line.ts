import { deviceToday, typedDate } from '@/shared/domain/local-dates'
import { plural } from '@/shared/domain/plural'

import type { PlatformGroup } from './api'

/**
 * What the platform's list says under a Group's name, and whether it takes "SEM OWNER". With the
 * counts missing (an events-api that does not send them yet) it says nothing, and never "SEM OWNER".
 */
export function groupLine(
  { ownerCount, memberCount, createdAt }: PlatformGroup,
  now: Date,
): { text: string | null; withoutOwner: boolean } {
  if (ownerCount === undefined || memberCount === undefined) {
    return { text: null, withoutOwner: false }
  }
  if (memberCount === 0) {
    const created = deviceToday(new Date(createdAt))
    const text = created === deviceToday(now) ? 'criado hoje' : `criado em ${typedDate(created)}`
    return { text, withoutOwner: true }
  }
  const people = plural(memberCount, 'pessoa', 'pessoas')
  if (ownerCount === 0) return { text: people, withoutOwner: true }
  return { text: `${plural(ownerCount, 'Owner', 'Owners')} · ${people}`, withoutOwner: false }
}
