import {
  dehydrate,
  hydrate,
  type DehydratedState,
  type Query,
  type QueryClient,
} from '@tanstack/react-query'

/** Where the last reads are kept between runs of the app: one blob of text. */
export type CacheStorage = {
  read: () => Promise<string | null>
  write: (text: string) => Promise<void>
  remove: () => Promise<void>
}

/** The person's Groups: without them the Início has no Group to show the saved Events of. */
const isGroupList = (key: readonly unknown[]) => key[0] === 'groups' && key.length === 1

const isGroupEvents = (key: readonly unknown[]) =>
  key[0] === 'groups' && typeof key[1] === 'number' && key[2] === 'events'

/**
 * A read worth keeping for the plane: an Event, its schedule, a Group's list of Events, or the
 * person's Groups.
 */
const isKeptRead = (key: readonly unknown[]) =>
  (key[0] === 'events' && typeof key[1] === 'number') || isGroupList(key) || isGroupEvents(key)

const isKeptSuccess = (query: Query) =>
  query.state.status === 'success' && isKeptRead(query.queryKey)

/** The first parts of the keys of the reads worth keeping (see `isKeptRead`). */
export const KEPT_READ_ROOTS = [['events'], ['groups']] as const

/** How long a persisted read may live without being used: it must outlast the app being closed. */
export const KEPT_READS_GC_MS = 7 * 24 * 60 * 60 * 1000

const WRITE_DELAY_MS = 1000

/**
 * Brings a saved read to the shape this version of the app reads, by its key; `undefined` drops
 * it. The file outlives an update of the app, so a read may have been saved by an older one.
 */
type UpgradeRead = (key: readonly unknown[], data: unknown) => unknown
type RestoreOptions = { upgrade?: UpgradeRead }

/** Puts the reads kept on the device back into the cache, as they were read (`dataUpdatedAt` too). */
export async function restoreReads(
  client: QueryClient,
  storage: CacheStorage,
  { upgrade = (_key, data) => data }: RestoreOptions = {},
) {
  try {
    const text = await storage.read()
    if (!text) return
    const saved = JSON.parse(text) as DehydratedState
    const queries = saved.queries.flatMap((query) => {
      const data = upgrade(query.queryKey, query.state.data)
      return data === undefined ? [] : [{ ...query, state: { ...query.state, data } }]
    })
    hydrate(client, { ...saved, queries })
  } catch {
    // Unreadable or from another version: start from an empty cache, never block the app.
  }
}

/**
 * Keeps the last successful read of each Event (and its schedule, and the lists of Events and of
 * Groups) on the device, shortly after it changes. An emptied cache (sign-out) empties it too. Returns the stop.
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
      shouldDehydrateQuery: isKeptSuccess,
    })
    const done = state.queries.length ? storage.write(JSON.stringify(state)) : storage.remove()
    done.catch(() => {})
  }
  const cache = client.getQueryCache()
  const unsubscribe = cache.subscribe(() => {
    // An emptied cache (sign-out) wipes the file at once: nobody else's reads stay on the device.
    if (cache.getAll().length === 0) {
      if (timer) clearTimeout(timer)
      save()
    } else timer ??= setTimeout(save, delay)
  })
  return () => {
    unsubscribe()
    if (timer) clearTimeout(timer)
  }
}

/**
 * Restores the last reads, then starts keeping them: they come back before they start being kept,
 * so an empty cache never wipes them. `stop` holds even if they are still being restored.
 */
export function keepLastReads(
  client: QueryClient,
  storage: CacheStorage,
  options: RestoreOptions = {},
) {
  let stopped = false
  let stopPersisting = () => {}
  const restored = restoreReads(client, storage, options).then(() => {
    if (!stopped) stopPersisting = persistReads(client, storage)
  })
  const stop = () => {
    stopped = true
    stopPersisting()
  }
  return { restored, stop }
}
