import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { Pressable, Text } from 'react-native'

import { networkError } from '@/shared/lib/api-error'
import { persistReads, restoreReads } from '@/shared/lib/query-persistence'
import { mockBackend } from '@/shared/mock-backend'
import { useSession, userSchema, type Session } from '@/shared/session'

import { groupsRepository } from '../api'
import { GroupHome } from '../components/group-home'
import type { GroupNoteSource } from '../components/group-switcher'
import { hasSavedHome } from '../saved-home'
import { useGroupChoice } from '../group-choice-store'

function demoSession(userId: number): Session {
  const user = userSchema.parse(mockBackend.user(userId))
  return { id: `demo-${userId}`, user, live: false }
}

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

async function renderHome(
  onRefresh?: () => Promise<unknown>,
  withGroupNote?: GroupNoteSource,
  client = newClient(),
) {
  return render(
    <QueryClientProvider client={client}>
      <GroupHome onRefresh={onRefresh} withGroupNote={withGroupNote}>
        {({ group, switcher, refresh }) => (
          <>
            <Text>
              Início de {group.name} como {group.role}
            </Text>
            {switcher}
            <Pressable accessibilityRole="button" accessibilityLabel="Puxar" onPress={refresh} />
          </>
        )}
      </GroupHome>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  useGroupChoice.setState({ chosenBy: {} })
})

afterEach(() => jest.restoreAllMocks())

describe('GroupHome', () => {
  it("opens on the person's first Group, with their role there", async () => {
    useSession.setState({ session: demoSession(5) })

    await renderHome()

    expect(await screen.findByText('Início de Coral Jovem Vitória como VIEWER')).toBeOnTheScreen()
  })

  it('opens on the Groups saved on the device when there is no connection', async () => {
    useSession.setState({ session: demoSession(5) })
    let saved: string | null = null
    const storage = {
      read: async () => saved,
      write: async (text: string) => void (saved = text),
      remove: async () => void (saved = null),
    }
    const online = newClient()
    const stop = persistReads(online, storage, { delay: 0 })
    const home = await renderHome(undefined, undefined, online)
    await screen.findByText(/^Início de/)
    await waitFor(() => expect(saved).not.toBeNull())
    stop()
    await home.unmount()
    online.clear()

    const offline = newClient()
    offline.setDefaultOptions({ queries: { retry: false, staleTime: 0 } })
    await restoreReads(offline, storage)
    const list = jest.spyOn(groupsRepository, 'list').mockRejectedValue(networkError())
    await renderHome(undefined, undefined, offline)

    await waitFor(() => expect(list).toHaveBeenCalled())
    expect(screen.getByText('Início de Coral Jovem Vitória como VIEWER')).toBeOnTheScreen()
  })

  it('switches Group from the "Seus Groups" sheet and remembers the choice', async () => {
    useSession.setState({ session: demoSession(5) })
    await renderHome()

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Coral Jovem Vitória, trocar de Group' }),
    )
    expect(screen.getByText(/^Seus Groups/)).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Vocal Livre, Viewer' }))

    expect(await screen.findByText('Início de Vocal Livre como VIEWER')).toBeOnTheScreen()
    expect(useGroupChoice.getState().chosenBy[5]).toBe(1)
  })

  it('tells beside each Group\'s role what lies ahead there: "Viewer · 4 Events próximos"', async () => {
    useSession.setState({ session: demoSession(5) })
    await renderHome(undefined, (group, render) =>
      render(group.name === 'Vocal Livre' ? '4 Events próximos' : null),
    )

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Coral Jovem Vitória, trocar de Group' }),
    )

    expect(screen.getByText('Viewer · 4 Events próximos')).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Vocal Livre, Viewer · 4 Events próximos' }),
    ).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Coral Jovem Vitória, Viewer' })).toBeOnTheScreen()
  })

  it('opens on the remembered Group', async () => {
    useSession.setState({ session: demoSession(5) })
    useGroupChoice.setState({ chosenBy: { 5: 1 } })

    await renderHome()

    expect(await screen.findByText('Início de Vocal Livre como VIEWER')).toBeOnTheScreen()
  })

  it('says so to someone in no Group, and "Atualizar" looks again', async () => {
    useSession.setState({ session: demoSession(5) })
    jest.spyOn(mockBackend, 'groups').mockResolvedValueOnce([])
    await renderHome()

    expect(await screen.findByText('Você ainda não está em nenhum Group')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Atualizar' }))

    expect(await screen.findByText('Início de Coral Jovem Vitória como VIEWER')).toBeOnTheScreen()
  })

  it('lets someone in no Group sign in with another account', async () => {
    useSession.setState({ session: demoSession(7) })
    await renderHome()

    await fireEvent.press(await screen.findByRole('button', { name: 'Entrar com outra conta' }))

    expect(useSession.getState().session).toBeNull()
  })

  it('shows the error and tries again', async () => {
    useSession.setState({ session: demoSession(5) })
    jest.spyOn(mockBackend, 'groups').mockRejectedValueOnce(networkError(new Error('offline')))
    await renderHome()

    expect(
      await screen.findByText('Não foi possível conectar. Verifique sua internet e tente de novo.'),
    ).toBeOnTheScreen()
    await fireEvent.press(await screen.findByRole('button', { name: 'Tentar de novo' }))

    await waitFor(() =>
      expect(screen.getByText('Início de Coral Jovem Vitória como VIEWER')).toBeOnTheScreen(),
    )
  })

  it('gives the Início a refresh that reloads the Groups and the User', async () => {
    useSession.setState({ session: demoSession(5) })
    const onRefresh = jest.fn(async () => {})
    await renderHome(onRefresh)
    await screen.findByText(/^Início de/)
    const listGroups = jest.spyOn(mockBackend, 'groups')

    await fireEvent.press(screen.getByRole('button', { name: 'Puxar' }))

    await waitFor(() => expect(listGroups).toHaveBeenCalledTimes(1))
    expect(onRefresh).toHaveBeenCalledTimes(1)
  })
})

describe('whether the Início has a saved version to open', () => {
  const groups = [
    { id: 1, name: 'Vocal Livre' },
    { id: 2, name: 'Coral Jovem Vitória' },
  ]
  const GROUPS = ['groups']
  const eventsOf = (id: number) => ['groups', id, 'events']

  it.each<[string, [unknown[], unknown][], number | null, boolean]>([
    ['nothing is saved', [], null, false],
    ['only the Groups are', [[GROUPS, groups]], null, false],
    ['only the Events are', [[eventsOf(1), []]], null, false],
    [
      'the person was in no Group',
      [
        [GROUPS, []],
        [eventsOf(1), []],
      ],
      null,
      false,
    ],
    [
      'the first Group is, with its Events',
      [
        [GROUPS, groups],
        [eventsOf(1), []],
      ],
      null,
      true,
    ],
    [
      'the Events are of another Group',
      [
        [GROUPS, groups],
        [eventsOf(2), []],
      ],
      null,
      false,
    ],
    [
      'the chosen Group is, with its Events',
      [
        [GROUPS, groups],
        [eventsOf(2), []],
      ],
      2,
      true,
    ],
    [
      'the Events are not of the chosen Group',
      [
        [GROUPS, groups],
        [eventsOf(1), []],
      ],
      2,
      false,
    ],
  ])('when %s', (_, reads, chosen, expected) => {
    useSession.setState({ session: demoSession(5) })
    if (chosen) useGroupChoice.setState({ chosenBy: { 5: chosen } })
    const client = newClient()
    for (const [key, data] of reads) client.setQueryData(key, data)

    expect(hasSavedHome(client)).toBe(expected)
    client.clear()
  })
})
