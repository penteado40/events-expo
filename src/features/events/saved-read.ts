import { isScheduleKey } from './hooks/use-schedule'
import { scheduleSchema, type EventItem, type Schedule } from './schemas'

/**
 * A read saved on the device, brought to the shape this version of the app reads (ADR-0006): a
 * schedule saved before the marks of PROJ-202 has none, and what it kept in the old shape goes. One
 * the app can no longer read is dropped (`undefined`), never opened broken. The other reads pass.
 *
 * An item saved for "Todos" comes back with its Audience not told: before the events-api sent it,
 * the app saved "Todos" on every item, chosen list or not, and the two cannot be told apart. The
 * next read brings it.
 */
export function upgradeSavedRead(key: readonly unknown[], data: unknown): unknown {
  if (!isScheduleKey(key)) return data
  const schedule = scheduleSchema.safeParse(data)
  return schedule.success ? withoutSavedEveryone(schedule.data) : undefined
}

function withoutSavedEveryone(schedule: Schedule): Schedule {
  const forget = ({ audience, ...item }: EventItem): EventItem =>
    audience?.kind === 'SELECTED' ? { ...item, audience } : item
  return {
    ...schedule,
    generalInfo: schedule.generalInfo.map(forget),
    timeline: schedule.timeline.map((day) => ({ ...day, items: day.items.map(forget) })),
  }
}
