import { dehydrate, hydrate, type DehydratedState, type QueryClient } from '@tanstack/react-query'

/** Where the last reads are kept between runs of the app: one blob of text. */
export type CacheStorage = {
  read: () => Promise<string | null>
  write: (text: string) => Promise<void>
  remove: () => Promise<void>
}

/** A read worth keeping for the plane: an Event, its schedule, or a Group's list of Events. */
const isKeptRead = (key: readonly unknown[]) =>
  (key[0] === 'events' && typeof key[1] === 'number') ||
  (key[0] === 'groups' && typeof key[1] === 'number' && key[2] === 'events')

/** How long a persisted read may live without being used: it must outlast the app being closed. */
export const KEPT_READS_GC_MS = 7 * 24 * 60 * 60 * 1000

const WRITE_DELAY_MS = 1000

/** Puts the reads kept on the device back into the cache, as they were read (`dataUpdatedAt` too). */
export async function restoreReads(client: QueryClient, storage: CacheStorage) {
  try {
    const text = await storage.read()
    if (text) hydrate(client, JSON.parse(text) as DehydratedState)
  } catch {
    // Unreadable or from another version: start from an empty cache, never block the app.
  }
}

/**
 * Keeps the last successful read of each Event (and its schedule, and the Group's list) on the
 * device, shortly after it changes. An emptied cache (sign-out) empties it too. Returns the stop.
 */
export function persistReads(
  client: QueryClient,
  storage: CacheStorage,
  { delay = WRITE_DELAY_MS }: { delay?: number } = {},
) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const save = () => {
    timer = undefined
    const state = dehydrate(client, {
      shouldDehydrateQuery: (q) => q.state.status === 'success' && isKeptRead(q.queryKey),
    })
    const done = state.queries.length ? storage.write(JSON.stringify(state)) : storage.remove()
    done.catch(() => {})
  }
  const unsubscribe = client.getQueryCache().subscribe(() => {
    timer ??= setTimeout(save, delay)
  })
  return () => {
    unsubscribe()
    if (timer) clearTimeout(timer)
  }
}
