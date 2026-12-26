import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react-native'

import { mockBackend } from '@/shared/mock-backend'
import { useSession, userSchema } from '@/shared/session'

/**
 * A screen in the Demo mode Session of a sample User, with nothing read before: `events` answers
 * from the shared mock backend.
 */
export async function renderAs(userId: number, ui: React.ReactElement) {
  const user = userSchema.parse(mockBackend.user(userId))
  useSession.setState({ session: { id: `demo-${userId}`, user, live: false } })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const inClient = (screen: React.ReactElement) => (
    <QueryClientProvider client={client}>{screen}</QueryClientProvider>
  )
  const { unmount, rerender } = await render(inClient(ui))
  return { client, unmount, rerender: (next: React.ReactElement) => rerender(inClient(next)) }
}
