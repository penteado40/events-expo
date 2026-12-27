import type { EventItem, Schedule } from './schemas'
import { scheduleItems } from './schedule-lines'

/**
 * The items with that exact loose name in a Field of people, Drafts and Cancelled ones too: the ones
 * linking it changes (events-api PROJ-208). None for a name typed and not saved yet.
 */
export function itemsWithLooseName(schedule: Schedule, name: string): EventItem[] {
  return scheduleItems(schedule).filter((item) =>
    item.fields.some(
      (f) => f.type === 'PEOPLE' && f.people.some((p) => p.userId === null && p.name === name),
    ),
  )
}
