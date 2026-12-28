import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native'

import { networkError } from '@/shared/lib/api-error'
import { DEMO_OWNER_ID, DEMO_VIEWER_ID, mockBackend } from '@/shared/mock-backend'
import { useSession, userSchema } from '@/shared/session'

import { GroupPeople } from '../components/group-people'
import { TeamScreen } from '../components/team-screen'
import { useGroupChoice } from '../group-choice-store'

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() }
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }))

const VOCAL_LIVRE = 1
const owner = { email: 'bruno.reis@example.com' }

/** A Demo mode Session of a sample User: every call goes to the shared mock backend. */
function signInDemo(userId: number) {
  const user = userSchema.parse(mockBackend.user(userId))
  useSession.setState({ session: { id: `demo-${userId}`, user, live: false } })
}

async function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  })
  await render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

/** A Team of its own for a test that changes it (the shared mock backend keeps every change). */
async function newTeam(name: string, memberIds: number[] = []) {
  const team = await mockBackend.createTeam(owner, VOCAL_LIVRE, { name })
  for (const userId of memberIds) {
    await mockBackend.addTeamMember(owner, VOCAL_LIVRE, team.id, userId)
  }
  return team
}

const teamOf = async (teamId: number) =>
  (await mockBackend.groupTeams(owner, VOCAL_LIVRE)).find((t) => t.id === teamId)

beforeEach(() => {
  mockRouter.push.mockClear()
  mockRouter.back.mockClear()
  mockRouter.replace.mockClear()
  useGroupChoice.setState({ chosenBy: {} })
})

afterEach(() => jest.restoreAllMocks())

describe('Teams tab', () => {
  const vocalLivre = (role: 'OWNER' | 'VIEWER') => ({ id: VOCAL_LIVRE, name: 'Vocal Livre', role })
  const openTeamsTab = async () => fireEvent.press(screen.getByRole('tab', { name: 'Teams' }))

  it('"+ Team" creates a Team by name and opens it', async () => {
    signInDemo(DEMO_OWNER_ID)
    await renderWithQuery(<GroupPeople group={vocalLivre('OWNER')} />)
    await openTeamsTab()

    await fireEvent.press(screen.getByRole('button', { name: '+ Team' }))
    await fireEvent.changeText(screen.getByLabelText('Nome do Team'), 'Figurino')
    await fireEvent.press(screen.getByRole('button', { name: 'Criar Team' }))

    await waitFor(() => expect(mockRouter.push).toHaveBeenCalled())
    const created = (await mockBackend.groupTeams(owner, VOCAL_LIVRE)).find(
      (t) => t.name === 'Figurino',
    )!
    expect(mockRouter.push).toHaveBeenCalledWith(`/groups/1/teams/${created.id}`)
  })

  it('says why a name is refused and keeps the sheet open', async () => {
    signInDemo(DEMO_OWNER_ID)
    await renderWithQuery(<GroupPeople group={vocalLivre('OWNER')} />)
    await openTeamsTab()

    await fireEvent.press(screen.getByRole('button', { name: '+ Team' }))
    await fireEvent.changeText(screen.getByLabelText('Nome do Team'), 'banda')
    await fireEvent.press(screen.getByRole('button', { name: 'Criar Team' }))

    expect(
      await screen.findByText('Já existe um Team com este nome neste Group.'),
    ).toBeOnTheScreen()
    expect(mockRouter.push).not.toHaveBeenCalled()
  })

  it('stacks the first two faces of each Team on its card, and how many more', async () => {
    const team = await newTeam('Naipe', [3, 4, DEMO_VIEWER_ID])
    signInDemo(DEMO_OWNER_ID)
    await renderWithQuery(<GroupPeople group={vocalLivre('OWNER')} />)
    await openTeamsTab()

    const card = await screen.findByRole('button', { name: `${team.name}, 3 pessoas` })
    // In alphabetical order: Jacque Moreira, Lu Andrade, Matias Costa.
    expect(within(card).getByText('JM')).toBeOnTheScreen()
    expect(within(card).getByText('LA')).toBeOnTheScreen()
    expect(within(card).getByText('+1')).toBeOnTheScreen()
    expect(within(card).queryByText('MC')).toBeNull()
  })

  it('opens a Team from its card, for a Viewer too, who gets no "+ Team"', async () => {
    signInDemo(DEMO_VIEWER_ID)
    await renderWithQuery(<GroupPeople group={vocalLivre('VIEWER')} />)
    await openTeamsTab()

    await fireEvent.press(await screen.findByRole('button', { name: /^Banda/ }))
    expect(mockRouter.push).toHaveBeenCalledWith('/groups/1/teams/5')
    expect(screen.queryByRole('button', { name: '+ Team' })).toBeNull()
  })
})

describe('TeamScreen', () => {
  it('shows the Team, its Group, how many are in it and who', async () => {
    signInDemo(DEMO_OWNER_ID)
    await renderWithQuery(<TeamScreen groupId={VOCAL_LIVRE} teamId={4} />)

    expect(await screen.findByRole('header', { name: 'Cantores' })).toBeOnTheScreen()
    // The Group and the people are each read apart from the Team.
    expect(await screen.findByText('Team · Vocal Livre')).toBeOnTheScreen()
    expect(await screen.findByText('2 pessoas')).toBeOnTheScreen()
    expect(screen.getByText('Jacque Moreira')).toBeOnTheScreen()
    expect(screen.getByText('Lu Andrade')).toBeOnTheScreen()
  })

  it('renames the Team', async () => {
    signInDemo(DEMO_OWNER_ID)
    const team = await newTeam('Luz')
    await renderWithQuery(<TeamScreen groupId={VOCAL_LIVRE} teamId={team.id} />)

    await fireEvent.press(await screen.findByRole('button', { name: 'Renomear' }))
    const field = screen.getByLabelText('Nome do Team')
    expect(field.props.value).toBe('Luz')
    await fireEvent.changeText(field, 'Luz e som')
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }))

    expect(await screen.findByRole('header', { name: 'Luz e som' })).toBeOnTheScreen()
    expect((await teamOf(team.id))?.name).toBe('Luz e som')
  })

  it('adds people of the Group and takes them out, and the count follows', async () => {
    signInDemo(DEMO_OWNER_ID)
    const team = await newTeam('Coro', [3])
    await renderWithQuery(<TeamScreen groupId={VOCAL_LIVRE} teamId={team.id} />)
    expect(await screen.findByText('1 pessoa')).toBeOnTheScreen()

    await fireEvent.press(
      await screen.findByRole('button', { name: '+ Adicionar pessoas do Group' }),
    )
    // Only who is not in the Team yet is offered.
    expect(screen.queryByRole('button', { name: 'Adicionar Matias Costa' })).toBeNull()
    await fireEvent.press(screen.getByRole('button', { name: 'Adicionar Lu Andrade' }))
    expect(await screen.findByText('2 pessoas')).toBeOnTheScreen()
    expect((await teamOf(team.id))?.members).toContainEqual({ userId: DEMO_VIEWER_ID })
    await fireEvent.press(screen.getByRole('button', { name: 'Concluir' }))

    await fireEvent.press(screen.getByRole('button', { name: 'Tirar Matias do Team' }))
    expect(await screen.findByText('1 pessoa')).toBeOnTheScreen()
    expect((await teamOf(team.id))?.members).toEqual([{ userId: DEMO_VIEWER_ID }])
  })

  it('deletes the Team only after the confirmation, and leaves', async () => {
    signInDemo(DEMO_OWNER_ID)
    const team = await newTeam('Apoio')
    await renderWithQuery(<TeamScreen groupId={VOCAL_LIVRE} teamId={team.id} />)

    await fireEvent.press(await screen.findByRole('button', { name: 'Apagar Team' }))
    expect(await teamOf(team.id)).toBeDefined()
    expect(screen.getByText(/^Apagar o Team Apoio\?/)).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Apagar' }))

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    expect(await teamOf(team.id)).toBeUndefined()
  })

  it('shows a Viewer the Team with nothing to edit', async () => {
    signInDemo(DEMO_VIEWER_ID)
    await renderWithQuery(<TeamScreen groupId={VOCAL_LIVRE} teamId={4} />)

    expect(await screen.findByText('Jacque Moreira')).toBeOnTheScreen()
    for (const name of [
      'Renomear',
      '+ Adicionar pessoas do Group',
      'Tirar Jacque do Team',
      'Apagar Team',
    ]) {
      expect(screen.queryByRole('button', { name })).toBeNull()
    }
  })

  it('keeps the person in the Team when taking them out fails offline, and says so at once', async () => {
    signInDemo(DEMO_OWNER_ID)
    await renderWithQuery(<TeamScreen groupId={VOCAL_LIVRE} teamId={4} />)
    const takeOut = await screen.findByRole('button', { name: 'Tirar Jacque do Team' })
    jest.spyOn(mockBackend, 'removeTeamMember').mockRejectedValue(networkError())
    // The reload hangs, as on a dead connection: the error must not wait for it.
    jest.spyOn(mockBackend, 'groupTeams').mockReturnValue(new Promise(() => {}))

    await fireEvent.press(takeOut)

    expect(
      await screen.findByText('Não foi possível conectar. Verifique sua internet e tente de novo.'),
    ).toBeOnTheScreen()
    expect(screen.getByText('Jacque Moreira')).toBeOnTheScreen()
  })

  // Last in the file: it takes Matias and Lu out of the shared mock backend's Group for good.
  it('says why when the person to add left the Group meanwhile, and no longer offers them', async () => {
    signInDemo(DEMO_OWNER_ID)
    const team = await newTeam('Palco', [DEMO_VIEWER_ID])
    await renderWithQuery(<TeamScreen groupId={VOCAL_LIVRE} teamId={team.id} />)
    expect(await screen.findByText('1 pessoa')).toBeOnTheScreen()
    await fireEvent.press(
      await screen.findByRole('button', { name: '+ Adicionar pessoas do Group' }),
    )
    const matias = await screen.findByRole('button', { name: 'Adicionar Matias Costa' })
    // Another Owner takes both out of the Group: the one in the Team goes with the same reload.
    await mockBackend.removeViewer(owner, VOCAL_LIVRE, 3)
    await mockBackend.removeViewer(owner, VOCAL_LIVRE, DEMO_VIEWER_ID)

    await fireEvent.press(matias)

    expect((await screen.findAllByText('Recurso não encontrado.')).length).toBeGreaterThan(0)
    expect(await screen.findByText('0 pessoas')).toBeOnTheScreen()
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Adicionar Matias Costa' })).toBeNull(),
    )
    expect(screen.queryByText('Lu Andrade')).toBeNull()
  })
})
