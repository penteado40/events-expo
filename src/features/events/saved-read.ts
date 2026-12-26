import { isScheduleKey } from './hooks/use-schedule'
import { scheduleSchema } from './schemas'

/**
 * A read saved on the device, brought to the shape this version of the app reads (ADR-0006): a
 * schedule saved before the marks of PROJ-202 has none, and what it kept in the old shape goes. One
 * the app can no longer read is dropped (`undefined`), never opened broken. The other reads pass.
 */
export function upgradeSavedRead(key: readonly unknown[], data: unknown): unknown {
  if (!isScheduleKey(key)) return data
  const schedule = scheduleSchema.safeParse(data)
  return schedule.success ? schedule.data : undefined
}
