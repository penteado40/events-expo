import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react-native'
import { Text } from 'react-native'

import { mockBackend } from '@/shared/mock-backend'
import { useSession, userSchema } from '@/shared/session'

import { RouteGroup } from '../components/route-group'
import { useGroupChoice } from '../group-choice-store'

jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native')
  return { Redirect: ({ href }: { href: string }) => <Text>Redirect para {href}</Text> }
})

const NO_GROUP = 7

async function openAs(userId: number, groupId?: string) {
  const user = userSchema.parse(mockBackend.user(userId))
  useSession.setState({ session: { id: `demo-${userId}`, user, live: false } })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await render(
    <QueryClientProvider client={client}>
      <RouteGroup groupId={groupId}>{(id) => <Text>Tela do Group {id}</Text>}</RouteGroup>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  useGroupChoice.setState({ chosenBy: {}, hydrated: true })
})

afterEach(() => jest.restoreAllMocks())

describe('RouteGroup', () => {
  it('opens the screen in the Group the address names', async () => {
    await openAs(2, '1')

    expect(screen.getByText('Tela do Group 1')).toBeOnTheScreen()
  })

  it('opens it in the Group the Início shows when the address names none', async () => {
    const user = userSchema.parse(mockBackend.user(2))
    const other = user.memberships.at(-1)!.groupId
    useGroupChoice.setState({ chosenBy: { [user.id]: other } })

    await openAs(2)

    expect(await screen.findByText(`Tela do Group ${other}`)).toBeOnTheScreen()
  })

  it('waits for the remembered choice, so the screen never opens in another Group first', async () => {
    const user = userSchema.parse(mockBackend.user(2))
    const other = user.memberships.at(-1)!.groupId
    useGroupChoice.setState({ chosenBy: {}, hydrated: false })

    const groups = jest.spyOn(mockBackend, 'groups')
    await openAs(2)
    await waitFor(() => expect(groups).toHaveBeenCalled())

    expect(screen.queryByText(/Tela do Group/)).toBeNull()
    await act(() => useGroupChoice.setState({ chosenBy: { [user.id]: other }, hydrated: true }))
    expect(await screen.findByText(`Tela do Group ${other}`)).toBeOnTheScreen()
  })

  it('goes back to the Início when the Group in the address is not a number', async () => {
    await openAs(2, 'abc')

    expect(screen.getByText('Redirect para /')).toBeOnTheScreen()
  })

  it('goes back to the Início when there is no Group to open it in', async () => {
    await openAs(NO_GROUP)

    expect(await screen.findByText('Redirect para /')).toBeOnTheScreen()
  })
})
