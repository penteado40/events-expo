import { z } from 'zod'

/**
 * Local dates (PROJ-210, events-api ADR-0016): a calendar date as the place lives it, with the
 * timezone beside it, never converted to the device's or to UTC. Only "today" needs a clock.
 */

/** A calendar date, `YYYY-MM-DD`; compares correctly as a string. */
export type LocalDate = string

export const localDateSchema = z.iso.date()

/** An Event's "when": calendar dates without time, in its default timezone (IANA). */
export const periodSchema = z.object({
  startDate: localDateSchema,
  endDate: localDateSchema,
  timezone: z.string().min(1),
})

export type Period = z.infer<typeof periodSchema>

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const WEEKDAYS = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.']
const DAY_MS = 86_400_000

export const pad = (n: number) => String(n).padStart(2, '0')

function parts(date: LocalDate) {
  const [year, month, day] = date.split('-').map(Number)
  return { year, month, day }
}

/** The date as a UTC midnight: only to count days and find the weekday, never shown. */
function asUtc(date: LocalDate) {
  const { year, month, day } = parts(date)
  return Date.UTC(year, month - 1, day)
}

/** Today's date in a timezone. */
export function todayIn(timezone: string, now: Date): LocalDate {
  // en-CA writes YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

/** The clock time now in a timezone, "15:20". */
export function timeIn(timezone: string, now: Date): LocalTime {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now)
}

/** A real calendar date written `YYYY-MM-DD` (no 30 Feb). */
export function isLocalDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false
  const { year, month, day } = parts(text)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

/** A calendar date as a device clock time (noon, away from any DST jump), for a date picker. */
export function deviceDateOf(date: LocalDate): Date {
  const { year, month, day } = parts(date)
  return new Date(year, month - 1, day, 12)
}

/** Today's date where the device is; also the date a date picker chose. */
export function deviceToday(now: Date): LocalDate {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** A Finished event: its last day is over in its own timezone. Nobody sets it; it just happens. */
export function isFinished(period: Period, now: Date): boolean {
  return period.endDate < todayIn(period.timezone, now)
}

/** How many calendar days from one date to another: 1 from today to tomorrow. */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return Math.round((asUtc(to) - asUtc(from)) / DAY_MS)
}

/** How many calendar days a period spans, both ends included. */
export function periodDays({ startDate, endDate }: Period): number {
  return daysBetween(startDate, endDate) + 1
}

/** The date column of a list: "05" and "NOV". */
export function dayAndMonth(date: LocalDate): { day: string; month: string } {
  const { month, day } = parts(date)
  return { day: pad(day), month: MONTHS[month - 1].toUpperCase() }
}

/** The short weekday in pt-BR: "sex.". */
export function weekday(date: LocalDate): string {
  return WEEKDAYS[new Date(asUtc(date)).getUTCDay()]
}

/** The greeting's date: "qui., 29 de out.". */
export function longDate(date: LocalDate): string {
  const { month, day } = parts(date)
  return `${weekday(date)}, ${day} de ${MONTHS[month - 1]}.`
}

/** A day in words: "16 de nov.". */
export function dayLabel(date: LocalDate): string {
  const { month, day } = parts(date)
  return `${day} de ${MONTHS[month - 1]}.`
}

/** A period in words, without the weekday: "20 a 22 de nov.", "30 de dez. a 2 de jan.". */
export function periodLabel({ startDate, endDate }: Period): string {
  const start = parts(startDate)
  const end = parts(endDate)
  const dayOf = (d: { day: number; month: number }) => `${d.day} de ${MONTHS[d.month - 1]}.`
  if (startDate === endDate) return dayOf(start)
  const sameMonth = start.year === end.year && start.month === end.month
  return sameMonth ? `${start.day} a ${dayOf(end)}` : `${dayOf(start)} a ${dayOf(end)}`
}

/** A date as people type it, `DD/MM/AAAA`, read as a calendar date; null if it is not one. */
export function dateFromTyping(typed: string): LocalDate | null {
  const match = typed.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!match) return null
  const [, day, month, year] = match
  const date = `${year}-${pad(Number(month))}-${pad(Number(day))}`
  return isLocalDate(date) ? date : null
}

/** A date the way it is typed: "20/11/2026". */
export function typedDate(date: LocalDate): string {
  const { year, month, day } = parts(date)
  return `${pad(day)}/${pad(month)}/${year}`
}

/**
 * Puts the slashes into a date being typed on a number pad, on every keystroke: "2011" shows
 * "20/11" and one more digit "20/11/2". A slash typed by hand closes the day or the month early,
 * so "20/1/2027" stays as typed.
 */
export function typingDate(text: string): string {
  const fields = ['', '', '']
  const widths = [2, 2, 4]
  let at = 0
  const segments = text.replace(/[^\d/]/g, '').split('/')
  segments.forEach((segment, i) => {
    for (const digit of segment) {
      if (at > 2) break
      fields[at] += digit
      if (fields[at].length === widths[at]) at += 1
    }
    // A slash after a day or month still short of two digits closes it.
    const slashFollows = i < segments.length - 1
    if (slashFollows && at < 2 && fields[at]) at += 1
  })
  const shown = fields.filter(Boolean).join('/')
  // Keep a slash just typed after a short field, so the next digit lands in the next one.
  const openField = at < 3 && at > 0 && fields[at] === '' && fields[at - 1].length < widths[at - 1]
  return openField && text.endsWith('/') ? `${shown}/` : shown
}

/** A time of day as a place's clock shows it, `HH:mm`; compares correctly as a string. */
export type LocalTime = string

export const localTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)

/** A real time of day written `HH:mm`, from 00:00 to 23:59. */
export function isLocalTime(text: string): boolean {
  return localTimeSchema.safeParse(text).success
}

/** A time as people type it, `H:mm` or `HH:mm`, read as `HH:mm`; null if it is not one. */
export function timeFromTyping(typed: string): LocalTime | null {
  const match = typed.trim().match(/^(\d{1,2}):(\d{2})$/)
  if (!match) return null
  const time = `${pad(Number(match[1]))}:${match[2]}`
  return isLocalTime(time) ? time : null
}

/**
 * Puts the colon into a time being typed on a number pad: "004" shows "00:4". A colon typed by hand
 * after a single digit closes the hour early, so "9:05" stays as typed.
 */
export function typingTime(text: string): string {
  const [hourPart, ...rest] = text.replace(/[^\d:]/g, '').split(':')
  const closedEarly = rest.length > 0
  const digits = hourPart + rest.join('')
  const hourWidth = closedEarly && hourPart.length < 2 ? hourPart.length : 2
  const hour = digits.slice(0, hourWidth)
  const minutes = digits.slice(hourWidth, hourWidth + 2)
  if (minutes) return `${hour}:${minutes}`
  return closedEarly && hour ? `${hour}:` : hour
}

/** A day's heading in a schedule: "Sáb 21". */
export function dayHeading(date: LocalDate): string {
  const name = weekday(date).replace('.', '')
  return `${name[0].toUpperCase()}${name.slice(1)} ${parts(date).day}`
}

/** A date before the period's first day or after its last: "FORA DO PERÍODO". */
export function isOutsidePeriod(date: LocalDate, { startDate, endDate }: Period): boolean {
  return date < startDate || date > endDate
}
