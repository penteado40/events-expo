/**
 * The Personal note of a User who takes the place of a loose name in a Field they were already in
 * (events-api PROJ-204): theirs and, on another line, the one of the name; one alone when only one
 * exists or theirs already has the other, line by line.
 */
export function joinPersonalNotes(own: string, loose: string): string {
  if (!own || !loose) return own || loose
  return `\n${own}\n`.includes(`\n${loose}\n`) ? own : `${own}\n${loose}`
}
