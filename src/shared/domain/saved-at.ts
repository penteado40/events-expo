const pad = (n: number) => String(n).padStart(2, '0')

/**
 * When the version shown without a connection was read, as the app says it: "salvo às 14:32" for
 * today, "salvo em 05/11 às 14:32" for an older one. Device clock, `now` fixed in tests.
 */
export function savedAtLabel(readAt: number, now: Date): string {
  const at = new Date(readAt)
  const time = `${pad(at.getHours())}:${pad(at.getMinutes())}`
  const today = at.toDateString() === now.toDateString()
  return today
    ? `salvo às ${time}`
    : `salvo em ${pad(at.getDate())}/${pad(at.getMonth() + 1)} às ${time}`
}
