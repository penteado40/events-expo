import { dehydrate, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react-native'
import type { ReactNode } from 'react'

import { networkError, type ApiError } from '@/shared/lib/api-error'
import { persistReads, restoreReads, type CacheStorage } from '@/shared/lib/query-persistence'
import { mockBackend } from '@/shared/mock-backend'
import { useSession, userSchema } from '@/shared/session'

import { eventsRepository, scheduleRepository } from '../api'
import { useEvent } from '../hooks/use-event'
import { useGroupEvents } from '../hooks/use-group-events'
import { useSchedule } from '../hooks/use-schedule'
import { upgradeSavedRead } from '../saved-read'

const ENSAIO_DA_BANDA = 4

/** A device file in memory: what survives closing the app. */
function memoryStorage(): CacheStorage & { text: string | null } {
  const storage = {
    text: null as string | null,
    read: async () => storage.text,
    write: async (text: string) => {
      storage.text = text
    },
    remove: async () => {
      storage.text = null
    },
  }
  return storage
}

/** A fresh run of the app: an empty cache that always refetches, as after hours away. */
const newRun = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0 } } })
const wrapperFor = (client: QueryClient) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }

beforeEach(() => {
  const user = userSchema.parse(mockBackend.user(2))
  useSession.setState({ session: { id: 'demo-2', user, live: false } })
})
afterEach(() => jest.restoreAllMocks())

describe('the last read of an Event on the device', () => {
  it('is read again when the network fails, with the moment it was read', async () => {
    const storage = memoryStorage()
    const first = newRun()
    const stop = persistReads(first, storage, { delay: 0 })
    const online = await renderHook(() => useSchedule(ENSAIO_DA_BANDA), {
      wrapper: wrapperFor(first),
    })
    await waitFor(() => expect(online.result.current.data).toBeDefined())
    await waitFor(() => expect(storage.text).not.toBeNull())
    const readAt = online.result.current.dataUpdatedAt
    stop()

    // The app is opened again in airplane mode.
    const second = newRun()
    await restoreReads(second, storage)
    jest.spyOn(scheduleRepository, 'get').mockRejectedValue(networkError())
    const offline = await renderHook(() => useSchedule(ENSAIO_DA_BANDA), {
      wrapper: wrapperFor(second),
    })

    await waitFor(() => expect((offline.result.current.error as ApiError).code).toBe('NETWORK'))
    expect(offline.result.current.data).toEqual(online.result.current.data)
    expect(offline.result.current.dataUpdatedAt).toBe(readAt)
  })

  it('is not kept for a read that failed, nor for what is not an Event', async () => {
    const storage = memoryStorage()
    const client = newRun()
    const stop = persistReads(client, storage, { delay: 0 })

    client.setQueryData(['me'], { id: 1 })
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(storage.text).toBeNull()

    client.setQueryData(['events', 4], { id: 4 })
    await waitFor(() => expect(storage.text).toContain('"events"'))
    expect(storage.text).not.toContain('"me"')
    stop()
  })

  it('is dropped with the cache on sign-out', async () => {
    const storage = memoryStorage()
    const client = newRun()
    const stop = persistReads(client, storage, { delay: 0 })
    client.setQueryData(['events', 4], { id: 4 })
    await waitFor(() => expect(storage.text).not.toBeNull())

    client.clear()

    await waitFor(() => expect(storage.text).toBeNull())
    stop()
  })

  it('does not stop the app when what is saved cannot be read', async () => {
    const storage = memoryStorage()
    storage.text = '{not json'
    const client = newRun()

    await expect(restoreReads(client, storage)).resolves.toBeUndefined()
    expect(client.getQueryCache().getAll()).toHaveLength(0)
  })

  it('opens a schedule saved before the marks of PROJ-202, whole, with nothing struck', async () => {
    const storage = memoryStorage()
    const old = {
      id: 6,
      name: 'Passagem de som',
      when: { date: '2026-11-21', time: '16:00', timezone: 'America/Manaus' },
      place: { name: 'Teatro Amazonas', timezone: null },
      state: 'PUBLISHED',
      highlight: false,
      fields: [{ id: 1, type: 'TEXT', name: 'Obs', value: 'Levar cabos', highlight: false }],
      audience: { kind: 'ALL' },
      updatedAt: null,
      updatedBy: null,
    }
    const first = newRun()
    first.setQueryData(['events', 3], { id: 3 })
    first.setQueryData(['events', 3, 'schedule'], {
      generalInfo: [],
      timeline: [{ date: '2026-11-21', items: [{ ...old, seen: { name: 'Passagem' } }] }],
      eventSeen: { place: 'Belém, PA' },
    })
    first.setQueryData(['events', 4, 'schedule'], { nothing: 'the app can read' })
    storage.text = JSON.stringify(dehydrate(first))
    const second = newRun()

    await restoreReads(second, storage, { upgrade: upgradeSavedRead })

    // Its "Todos" was the app's guess, not the API's word.
    const { audience: _, ...untold } = old
    expect(second.getQueryData(['events', 3, 'schedule'])).toStrictEqual({
      generalInfo: [],
      timeline: [{ date: '2026-11-21', items: [{ ...untold, marks: [] }] }],
      marks: [],
    })
    expect(second.getQueryData(['events', 3])).toEqual({ id: 3 })
    expect(second.getQueryData(['events', 4, 'schedule'])).toBeUndefined()
  })

  it('gives back as it was a schedule saved with its marks', async () => {
    const storage = memoryStorage()
    const { timeline, ...rest } = await scheduleRepository.get(ENSAIO_DA_BANDA)
    const audience = { kind: 'SELECTED' as const, userIds: [3] }
    const read = {
      ...rest,
      timeline: timeline.map((d) => ({ ...d, items: d.items.map((i) => ({ ...i, audience })) })),
    }
    const first = newRun()
    const marks = [{ attribute: 'place' as const, before: 'Sede', after: 'Estúdio' }]
    first.setQueryData(['events', 4, 'schedule'], { ...read, marks })
    storage.text = JSON.stringify(dehydrate(first))
    const second = newRun()

    await restoreReads(second, storage, { upgrade: upgradeSavedRead })

    expect(second.getQueryData(['events', 4, 'schedule'])).toEqual({ ...read, marks })
  })

  it('keeps the Event and the Group list too, with the moment they were read', async () => {
    const storage = memoryStorage()
    const first = newRun()
    const stop = persistReads(first, storage, { delay: 0 })
    const online = await renderHook(
      () => ({ event: useEvent(ENSAIO_DA_BANDA), list: useGroupEvents(1) }),
      { wrapper: wrapperFor(first) },
    )
    await waitFor(() => expect(online.result.current.event.data).toBeDefined())
    await waitFor(() => expect(online.result.current.list.data).toBeDefined())
    await waitFor(() => expect(storage.text).toContain('"groups"'))
    stop()

    const second = newRun()
    await restoreReads(second, storage)
    jest.spyOn(eventsRepository, 'get').mockRejectedValue(networkError())
    jest.spyOn(eventsRepository, 'listByGroup').mockRejectedValue(networkError())
    const offline = await renderHook(
      () => ({ event: useEvent(ENSAIO_DA_BANDA), list: useGroupEvents(1) }),
      { wrapper: wrapperFor(second) },
    )

    await waitFor(() => expect(offline.result.current.event.isError).toBe(true))
    await waitFor(() => expect(offline.result.current.list.isError).toBe(true))
    expect(offline.result.current.event.data).toEqual(online.result.current.event.data)
    expect(offline.result.current.list.data).toEqual(online.result.current.list.data)
    expect(offline.result.current.event.dataUpdatedAt).toBe(
      online.result.current.event.dataUpdatedAt,
    )
  })

  it('is wiped at once on sign-out, not after the write delay', async () => {
    const storage = memoryStorage()
    const client = newRun()
    const stop = persistReads(client, storage, { delay: 60_000 })
    client.setQueryData(['events', 4], { id: 4 })
    storage.text = '{"saved":"before"}'

    client.clear()

    await waitFor(() => expect(storage.text).toBeNull())
    stop()
  })
})
