import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'

import { networkError } from '@/shared/lib/api-error'
import { mockBackend, SUPER_ADMIN_ID } from '@/shared/mock-backend'
import { useSession, userSchema } from '@/shared/session'

import { adminRepository } from '../api'
import { AdminGroupScreen } from '../components/admin-group-screen'
import { AdminGroupsScreen } from '../components/admin-groups-screen'
import { NewGroupScreen } from '../components/new-group-screen'

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() }
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }))

const VOCAL_LIVRE = 1
const MATIAS = 3

async function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  })
  await render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

beforeEach(() => {
  const user = userSchema.parse(mockBackend.user(SUPER_ADMIN_ID))
  useSession.setState({ session: { id: 'demo-admin', user, live: false } })
})

afterEach(() => {
  jest.restoreAllMocks()
  mockRouter.replace.mockClear()
})

const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text)
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }))

const membersOf = (groupId: number) =>
  mockBackend.groupMembers({ email: 'admin@local.test' }, groupId)

describe('AdminGroupsScreen', () => {
  it('never says SEM OWNER of a Group whose counts the API left out', async () => {
    jest
      .spyOn(adminRepository, 'listGroups')
      .mockResolvedValue([{ id: 1, name: 'Vocal Livre', createdAt: '2026-08-01T12:00:00.000Z' }])
    await renderWithQuery(<AdminGroupsScreen />)

    expect(await screen.findByText('Vocal Livre')).toBeOnTheScreen()
    expect(screen.queryByText('Sem Owner')).toBeNull()
  })
})

describe('AdminGroupScreen', () => {
  it('says the rule when the last Owner is demoted, asking and sending nothing', async () => {
    const demote = jest.spyOn(adminRepository, 'demoteOwner')
    await renderWithQuery(<AdminGroupScreen groupId={VOCAL_LIVRE} />)

    await fireEvent.press(await screen.findByRole('button', { name: 'Rebaixar Bruno Reis' }))

    expect(
      await screen.findByText('O Group não pode ficar sem Owner: defina outro Owner antes.'),
    ).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Rebaixar Bruno Reis' })).toBeOnTheScreen()
    expect(screen.queryByText(/^Rebaixar Bruno\?/)).toBeNull()
    expect(demote).not.toHaveBeenCalled()
  })

  it('demotes an Owner only once confirmed, and takes them off the list', async () => {
    const demote = jest.spyOn(adminRepository, 'demoteOwner')
    await adminRepository.promoteToOwner(VOCAL_LIVRE, MATIAS)
    await renderWithQuery(<AdminGroupScreen groupId={VOCAL_LIVRE} />)

    await fireEvent.press(await screen.findByRole('button', { name: 'Rebaixar Matias Costa' }))
    expect(screen.getByText(/^Rebaixar Matias\?/)).toBeOnTheScreen()
    await press('Cancelar')
    expect(demote).not.toHaveBeenCalled()

    await press('Rebaixar Matias Costa')
    await press('Rebaixar')

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Rebaixar Matias Costa' })).toBeNull(),
    )
    expect(screen.getByRole('button', { name: 'Rebaixar Bruno Reis' })).toBeOnTheScreen()
  })

  it('drops the last-Owner refusal once another Owner is defined', async () => {
    await renderWithQuery(<AdminGroupScreen groupId={VOCAL_LIVRE} />)
    await fireEvent.press(await screen.findByRole('button', { name: 'Rebaixar Bruno Reis' }))
    const refusal = 'O Group não pode ficar sem Owner: defina outro Owner antes.'
    await screen.findByText(refusal)

    await type('E-mail do novo Owner', 'lu.andrade@example.com')
    await press('Definir')

    await screen.findByRole('button', { name: 'Rebaixar Lu Andrade' })
    expect(screen.queryByText(refusal)).toBeNull()
    // The mock keeps its state between tests: Lu goes back to being a Viewer.
    const lu = (await membersOf(VOCAL_LIVRE)).find((m) => m.name === 'Lu Andrade')!
    await adminRepository.demoteOwner(VOCAL_LIVRE, lu.userId)
  })

  const defineByEmail = async (email: string) => {
    await renderWithQuery(<AdminGroupScreen groupId={VOCAL_LIVRE} />)
    await screen.findByRole('button', { name: 'Rebaixar Bruno Reis' })
    await type('E-mail do novo Owner', email)
    await press('Definir')
  }

  it('makes a Viewer an Owner by email at once, asking nothing else', async () => {
    await defineByEmail(' Lu.Andrade@example.com ')

    expect(await screen.findByRole('button', { name: 'Rebaixar Lu Andrade' })).toBeOnTheScreen()
    expect(screen.queryByLabelText('Nome')).toBeNull()
  })

  it('sends an Owner once, so a second submit cannot lose the link', async () => {
    const add = jest.spyOn(adminRepository, 'addOwner')
    await defineByEmail('nina.alves@example.com')
    await type('Nome', 'Nina Alves')
    await type('Telefone com DDI', '+55 27 96666-1234')
    const email = screen.getByLabelText('E-mail do novo Owner')
    await fireEvent(email, 'submitEditing')
    await fireEvent(email, 'submitEditing')

    expect(await screen.findByText('Nina está no Group')).toBeOnTheScreen()
    expect(add).toHaveBeenCalledTimes(1)
  })

  it('clears the error of a promotion once trying again works', async () => {
    jest.spyOn(adminRepository, 'promoteToOwner').mockRejectedValueOnce(networkError())
    await defineByEmail('matias.costa@example.com')
    await screen.findByText(networkError().message)

    await press('Definir')

    await screen.findByRole('button', { name: 'Rebaixar Matias Costa' })
    await waitFor(() => expect(screen.queryByText(networkError().message)).toBeNull())
  })

  it('says who is already an Owner, asking nothing else', async () => {
    await defineByEmail('bruno.reis@example.com')

    expect(await screen.findByText('Bruno Reis já é Owner deste Group.')).toBeOnTheScreen()
    expect(screen.queryByLabelText('Nome')).toBeNull()
  })

  it('asks name and phone of someone outside the Group, then shows the link to pass on', async () => {
    await defineByEmail('paula.lima@example.com')
    await type('Nome', 'Paula Lima')
    await type('Telefone com DDI', '+55 27 98888-1234')
    await press('Definir')

    expect(await screen.findByText('Paula está no Group')).toBeOnTheScreen()
    expect(screen.getByLabelText('Link de ativação')).toBeOnTheScreen()

    await press('Concluir')
    expect(await screen.findByRole('button', { name: 'Rebaixar Paula Lima' })).toBeOnTheScreen()
    expect(screen.queryByLabelText('Link de ativação')).toBeNull()
  })
})

describe('NewGroupScreen', () => {
  it('sends the Super admin to the list when the answer of the creation was lost', async () => {
    jest.spyOn(adminRepository, 'createGroup').mockRejectedValueOnce(networkError())
    await renderWithQuery(<NewGroupScreen />)

    await type('Nome do Group', 'Grupo Incerto')
    await press('Criar Group')

    expect(
      await screen.findByText(/pode ter sido criado: confira a lista antes de tentar de novo/),
    ).toBeOnTheScreen()
  })

  it('says the Group was created even when its people do not load', async () => {
    jest.spyOn(adminRepository, 'addOwner').mockRejectedValueOnce(networkError())
    jest.spyOn(adminRepository, 'listMembers').mockRejectedValueOnce(networkError())
    await renderWithQuery(<NewGroupScreen />)

    await fillWithOwner('Coro Sem Rede', 'davi.rocha@example.com')

    expect(
      await screen.findByText('O Group foi criado, mas o Owner não foi definido.'),
    ).toBeOnTheScreen()
  })

  const createdId = async (name: string) =>
    (await adminRepository.listGroups()).find((g) => g.name === name)!.id

  it('creates a Group without an Owner and opens it', async () => {
    await renderWithQuery(<NewGroupScreen />)

    await type('Nome do Group', 'Quarteto Aurora')
    expect(screen.queryByLabelText('Nome')).toBeNull()
    await press('Criar Group')

    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalled())
    const id = await createdId('Quarteto Aurora')
    expect(mockRouter.replace).toHaveBeenCalledWith(`/admin/groups/${id}`)
    await expect(membersOf(id)).resolves.toEqual([])
  })

  const fillWithOwner = async (group: string, email: string) => {
    await type('Nome do Group', group)
    await type('E-mail', email)
    await type('Nome', 'Caio Nunes')
    await type('Telefone com DDI', '+55 27 97777-1234')
    await press('Criar Group')
  }

  it('creates a Group with its first Owner and shows the link to pass on', async () => {
    await renderWithQuery(<NewGroupScreen />)

    await fillWithOwner('Banda da Serra', 'caio.nunes@example.com')

    expect(await screen.findByText('Caio está no Group')).toBeOnTheScreen()
    expect(screen.getByLabelText('Link de ativação')).toBeOnTheScreen()
  })

  it('creates nothing while the Owner’s fields are wrong', async () => {
    const create = jest.spyOn(adminRepository, 'createGroup')
    await renderWithQuery(<NewGroupScreen />)

    await fillWithOwner('Coro Novo', 'caio@')

    expect(await screen.findByText('E-mail inválido.')).toBeOnTheScreen()
    expect(create).not.toHaveBeenCalled()
  })

  it('keeps the Group when its Owner fails, and tries only the Owner again', async () => {
    const create = jest.spyOn(adminRepository, 'createGroup')
    jest.spyOn(adminRepository, 'addOwner').mockRejectedValueOnce(networkError())
    await renderWithQuery(<NewGroupScreen />)

    await fillWithOwner('Teatro Vila', 'iara.pinto@example.com')

    expect(
      await screen.findByText(/O Group foi criado, mas ainda está sem Owner\./),
    ).toBeOnTheScreen()
    await press('Definir')

    expect(await screen.findByText('Caio está no Group')).toBeOnTheScreen()
    expect(create).toHaveBeenCalledTimes(1)
    const members = await membersOf(await createdId('Teatro Vila'))
    expect(members).toEqual([expect.objectContaining({ role: 'OWNER' })])

    // Back on the Group's screen, the attempt that failed is over.
    await press('Concluir')
    expect(await screen.findByRole('button', { name: 'Rebaixar Caio Nunes' })).toBeOnTheScreen()
    expect(screen.getByLabelText('E-mail do novo Owner')).toHaveDisplayValue('')
    expect(screen.queryByLabelText('Nome')).toBeNull()
  })
})
