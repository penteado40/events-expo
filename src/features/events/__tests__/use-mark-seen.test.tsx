import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react-native'
import type { ReactNode } from 'react'

import { mockBackend } from '@/shared/mock-backend'
import { useSession, userSchema } from '@/shared/session'

import { useMarkSeen } from '../hooks/use-mark-seen'
import { useSchedule } from '../hooks/use-schedule'

const LU = 5
/** Saída Manaus, published, Lu goes. */
const MANAUS = 3

/** Lu, a Participant, in Demo mode: `schedule` answers from the shared mock backend. */
function wrapper() {
  const user = userSchema.parse(mockBackend.user(LU))
  useSession.setState({ session: { id: 'demo-5', user, live: false } })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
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

  it('marks nothing while it may not read the schedule', async () => {
    const markSeen = jest.spyOn(mockBackend, 'markSeen')
    const schedule = jest.spyOn(mockBackend, 'schedule')

    await renderHook(() => useMarkSeen(MANAUS, { enabled: false }), { wrapper: wrapper() })

    expect(schedule).not.toHaveBeenCalled()
    expect(markSeen).not.toHaveBeenCalled()
  })
})
