type Read = {
  error: unknown
  data: unknown
  dataUpdatedAt: number
  refetch: () => unknown
}

/** The last read is what shows: when it is from, why the new one failed, and how to read again. */
export type LastRead = { readAt: number; error: unknown; retry: () => void }

/**
 * For a screen over several reads (the Event and its schedule, or its Participants): when a new
 * read of any fails, the oldest of what is on screen (story 90); `null` while none failed.
 */
export function lastRead(reads: Read[]): LastRead | null {
  const shown = reads.filter((read) => read.data !== undefined)
  const failed = shown.filter((read) => read.error)
  if (failed.length === 0) return null
  return {
    readAt: Math.min(...shown.map((read) => read.dataUpdatedAt)),
    error: failed[0].error,
    // The ones that never came too, so one tap brings the whole screen back.
    retry: () => reads.filter((read) => read.error).forEach((read) => void read.refetch()),
  }
}
