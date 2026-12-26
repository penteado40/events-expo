import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, renderHook, screen, waitFor } from '@testing-library/react-native'
import type { ReactNode } from 'react'
import { Text } from 'react-native'

import { networkError } from '@/shared/lib/api-error'
import { mockBackend } from '@/shared/mock-backend'
import { useSession, userSchema } from '@/shared/session'

import { eventsRepository, scheduleRepository } from '../api'
import { useMarkSeen } from '../hooks/use-mark-seen'
import { useSchedule } from '../hooks/use-schedule'

const LU = 5
/** Saída Manaus, published, Lu goes. */
const MANAUS = 3

/**
 * Lu, a Participant, in Demo mode: `schedule` answers from the shared mock backend. Reads go stale
 * at once, so any screen mounted reads again unless the visit holds the read.
 */
function wrapper(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  const user = userSchema.parse(mockBackend.user(LU))
  useSession.setState({ session: { id: 'demo-5', user, live: false } })
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
}

afterEach(() => jest.restoreAllMocks())

describe('opening the Event marks the Last seen', () => {
  it('marks it once, with the seenUpTo of the schedule read', async () => {
    const markSeen = jest.spyOn(mockBackend, 'markSeen')
    const { result, rerender } = await renderHook(
      () => {
        useMarkSeen(MANAUS)
        return useSchedule(MANAUS)
      },
      { wrapper: wrapper() },
    )

    await waitFor(() => expect(markSeen).toHaveBeenCalledTimes(1))
    await rerender({})
    await rerender({})

    const seenUpTo = result.current.data?.seenUpTo
    expect(seenUpTo).toEqual(expect.any(String))
    expect(markSeen).toHaveBeenCalledTimes(1)
    expect(markSeen).toHaveBeenCalledWith({ email: 'lu.andrade@example.com' }, MANAUS, { seenUpTo })
  })

  it('keeps the read on screen with its marks: the schedule is not read again', async () => {
    const schedule = jest.spyOn(mockBackend, 'schedule')
    const markSeen = jest.spyOn(mockBackend, 'markSeen')
    await renderHook(
      () => {
        useMarkSeen(MANAUS)
        return useSchedule(MANAUS)
      },
      { wrapper: wrapper() },
    )

    await waitFor(() => expect(markSeen).toHaveBeenCalledTimes(1))

    expect(schedule).toHaveBeenCalledTimes(1)
  })

  it('holds the read through the visit: another screen of the Event neither reads nor marks again', async () => {
    const schedule = jest.spyOn(mockBackend, 'schedule')
    const markSeen = jest.spyOn(mockBackend, 'markSeen')
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const useOpened = () => {
      useMarkSeen(MANAUS)
      return useSchedule(MANAUS)
    }
    const summary = await renderHook(useOpened, { wrapper: wrapper(client) })
    await waitFor(() => expect(markSeen).toHaveBeenCalledTimes(1))

    const timeline = await renderHook(useOpened, { wrapper: wrapper(client) })
    const item = await renderHook(() => useSchedule(MANAUS), { wrapper: wrapper(client) })

    expect(timeline.result.current.data?.seenUpTo).toBe(summary.result.current.data?.seenUpTo)
    expect(item.result.current.data?.seenUpTo).toBe(summary.result.current.data?.seenUpTo)
    expect(schedule).toHaveBeenCalledTimes(1)
    expect(markSeen).toHaveBeenCalledTimes(1)
  })

  it('reads and marks again on the next opening, once every screen of the visit is left', async () => {
    const schedule = jest.spyOn(mockBackend, 'schedule')
    const markSeen = jest.spyOn(mockBackend, 'markSeen')
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const useOpened = () => {
      useMarkSeen(MANAUS)
      return useSchedule(MANAUS)
    }
    const first = await renderHook(useOpened, { wrapper: wrapper(client) })
    await waitFor(() => expect(markSeen).toHaveBeenCalledTimes(1))
    await first.unmount()
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))

    const next = await renderHook(useOpened, { wrapper: wrapper(client) })

    await waitFor(() => expect(markSeen).toHaveBeenCalledTimes(2))
    expect(schedule).toHaveBeenCalledTimes(2)
    expect(next.result.current.data?.seenUpTo).not.toBe(markSeen.mock.calls[0][2].seenUpTo)
  })

  it('reads again before marking, however fresh the read it finds (the Início reads it too)', async () => {
    const schedule = jest.spyOn(mockBackend, 'schedule')
    const markSeen = jest.spyOn(mockBackend, 'markSeen')
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
    })
    const inicio = await renderHook(() => useSchedule(MANAUS), { wrapper: wrapper(client) })
    await waitFor(() => expect(inicio.result.current.data).toBeDefined())
    const found = inicio.result.current.data?.seenUpTo

    await renderHook(() => useMarkSeen(MANAUS), { wrapper: wrapper(client) })

    await waitFor(() => expect(markSeen).toHaveBeenCalledTimes(1))
    expect(schedule).toHaveBeenCalledTimes(2)
    expect(markSeen.mock.calls[0][2].seenUpTo).not.toBe(found)
  })

  it('marks when the read of the visit brings the seenUpTo of before: nothing changed since', async () => {
    const markSeen = jest.spyOn(mockBackend, 'markSeen')
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const read = await scheduleRepository.get(MANAUS)
    client.setQueryData(['events', MANAUS, 'schedule'], read)
    const get = jest.spyOn(scheduleRepository, 'get').mockResolvedValue(read)

    await renderHook(() => useMarkSeen(MANAUS), { wrapper: wrapper(client) })

    await waitFor(() => expect(markSeen).toHaveBeenCalledTimes(1))
    expect(get).toHaveBeenCalledTimes(1)
  })

  it('never sends a saved read, not even when reading again fails; marks once a read comes', async () => {
    const markSeen = jest.spyOn(mockBackend, 'markSeen')
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const saved = await scheduleRepository.get(MANAUS)
    client.setQueryData(['events', MANAUS, 'schedule'], saved, { updatedAt: Date.now() })
    const get = jest.spyOn(scheduleRepository, 'get').mockRejectedValue(networkError())
    const { result } = await renderHook(
      () => {
        useMarkSeen(MANAUS)
        return useSchedule(MANAUS)
      },
      { wrapper: wrapper(client) },
    )
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.data).toEqual(saved)
    expect(markSeen).not.toHaveBeenCalled()

    get.mockRestore()
    await act(async () => {
      await result.current.refetch()
    })

    await waitFor(() => expect(markSeen).toHaveBeenCalledTimes(1))
    expect(markSeen.mock.calls[0][2].seenUpTo).not.toBe(saved.seenUpTo)
  })

  it('goes on through the Event’s bar, which swaps one screen for the other', async () => {
    const schedule = jest.spyOn(mockBackend, 'schedule')
    const markSeen = jest.spyOn(mockBackend, 'markSeen')
    function Screen({ name }: { name: string }) {
      useMarkSeen(MANAUS)
      return <Text>{`${name} ${useSchedule(MANAUS).data?.seenUpTo ?? '…'}`}</Text>
    }
    const { rerender } = await render(<Screen key="summary" name="Resumo" />, {
      wrapper: wrapper(),
    })
    await waitFor(() => expect(markSeen).toHaveBeenCalledTimes(1))
    const { seenUpTo } = markSeen.mock.calls[0][2]

    await rerender(<Screen key="timeline" name="Timeline" />)
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))

    expect(screen.getByText(`Timeline ${seenUpTo}`)).toBeOnTheScreen()
    expect(schedule).toHaveBeenCalledTimes(1)
    expect(markSeen).toHaveBeenCalledTimes(1)
  })

  it('waits for the Event when the one on screen is older than the schedule’s marks', async () => {
    const markSeen = jest.spyOn(mockBackend, 'markSeen')
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
    })
    const old = await eventsRepository.get(MANAUS)
    client.setQueryData(['events', MANAUS], old, { updatedAt: Date.now() - 1000 })
    const read = await scheduleRepository.get(MANAUS)
    jest.spyOn(scheduleRepository, 'get').mockResolvedValue({
      ...read,
      marks: [{ attribute: 'place', before: old.place, after: 'Belém, PA' }],
    })
    let answer = (_: typeof old) => {}
    const get = jest
      .spyOn(eventsRepository, 'get')
      .mockReturnValue(new Promise((resolve) => (answer = resolve)))

    await renderHook(() => useMarkSeen(MANAUS), { wrapper: wrapper(client) })
    await waitFor(() => expect(get).toHaveBeenCalledTimes(1))
    expect(markSeen).not.toHaveBeenCalled()
    await act(async () => answer({ ...old, place: 'Belém, PA' }))

    await waitFor(() => expect(markSeen).toHaveBeenCalledTimes(1))
    expect(client.getQueryData(['events', MANAUS])).toMatchObject({ place: 'Belém, PA' })
  })

  it('marks nothing while it may not read the schedule', async () => {
    const markSeen = jest.spyOn(mockBackend, 'markSeen')
    const schedule = jest.spyOn(mockBackend, 'schedule')

    await renderHook(() => useMarkSeen(MANAUS, { enabled: false }), { wrapper: wrapper() })

    expect(schedule).not.toHaveBeenCalled()
    expect(markSeen).not.toHaveBeenCalled()
  })
})
