import { contractImplementations } from '@/shared/mock-backend/__tests__/contract'

import { createHttpAdminRepository } from '../api'
import { createMockAdminRepository } from '../mock'

const implementations = contractImplementations(
  createMockAdminRepository,
  createHttpAdminRepository,
)

const ADMIN = 'admin@local.test'
const OWNER = 'bruno.reis@example.com'
const VOCAL_LIVRE = 1
const BRUNO = 2
const LU = 5

describe.each(implementations)('AdminRepository contract (%s)', (_, createRepository) => {
  it('lists every Group of the platform by name, with its Owners and people counted', async () => {
    const repo = createRepository(ADMIN)

    await expect(repo.listGroups()).resolves.toEqual([
      expect.objectContaining({ name: 'Coral Jovem Vitória', ownerCount: 1, memberCount: 2 }),
      expect.objectContaining({ name: 'Vocal Livre', ownerCount: 1, memberCount: 5 }),
    ])
  })

  it('creates a Group with its name trimmed and nobody in it', async () => {
    const repo = createRepository(ADMIN)

    const group = await repo.createGroup('  Quarteto Aurora ')

    expect(group).toMatchObject({ name: 'Quarteto Aurora' })
    await expect(repo.listMembers(group.id)).resolves.toEqual([])
  })

  it('refuses a blank Group name with VALIDATION_ERROR', async () => {
    const repo = createRepository(ADMIN)

    await expect(repo.createGroup('  ')).rejects.toMatchObject({ code: 'VALIDATION_ERROR' })
  })

  it('makes a Viewer an Owner', async () => {
    const repo = createRepository(ADMIN)

    await repo.promoteToOwner(VOCAL_LIVRE, LU)

    await expect(repo.listMembers(VOCAL_LIVRE)).resolves.toContainEqual(
      expect.objectContaining({ userId: LU, role: 'OWNER' }),
    )
  })

  it('demotes an Owner to Viewer while another one stays', async () => {
    const repo = createRepository(ADMIN)
    await repo.promoteToOwner(VOCAL_LIVRE, LU)

    await repo.demoteOwner(VOCAL_LIVRE, BRUNO)

    await expect(repo.listMembers(VOCAL_LIVRE)).resolves.toContainEqual(
      expect.objectContaining({ userId: BRUNO, role: 'VIEWER' }),
    )
  })

  it('refuses to demote the last Owner with LAST_OWNER, changing nothing', async () => {
    const repo = createRepository(ADMIN)

    await expect(repo.demoteOwner(VOCAL_LIVRE, BRUNO)).rejects.toMatchObject({
      code: 'LAST_OWNER',
    })

    await expect(repo.listMembers(VOCAL_LIVRE)).resolves.toContainEqual(
      expect.objectContaining({ userId: BRUNO, role: 'OWNER' }),
    )
  })

  const PAULA = {
    name: 'Paula Lima',
    email: 'paula.lima@example.com',
    phone: '+55 27 98888-1234',
  }

  it('defines an Owner by a new email: a Pending user, with the Activation link', async () => {
    const repo = createRepository(ADMIN)

    const added = await repo.addOwner(VOCAL_LIVRE, PAULA)

    expect(added).toMatchObject({ name: 'Paula Lima', isPending: true })
    expect(added.activationLink?.url).toMatch(/^https:/)
    await expect(repo.listMembers(VOCAL_LIVRE)).resolves.toContainEqual(
      expect.objectContaining({ userId: added.userId, role: 'OWNER', isPending: true }),
    )
  })

  it('defines an Owner who has an account, with no link, keeping their own name', async () => {
    const repo = createRepository(ADMIN)

    const added = await repo.addOwner(VOCAL_LIVRE, { ...PAULA, email: 'rita.souza@example.com' })

    expect(added).toMatchObject({ name: 'Rita Souza', isPending: false, activationLink: null })
  })

  it('refuses the email of someone already in the Group, or of the Super admin', async () => {
    const repo = createRepository(ADMIN)

    await expect(
      repo.addOwner(VOCAL_LIVRE, { ...PAULA, email: 'lu.andrade@example.com' }),
    ).rejects.toMatchObject({ code: 'ALREADY_A_GROUP_MEMBER' })
    await expect(repo.addOwner(VOCAL_LIVRE, { ...PAULA, email: ADMIN })).rejects.toMatchObject({
      code: 'SUPER_ADMIN_NOT_A_GROUP_MEMBER',
    })
  })

  it('refuses every write to an Owner: only the Super admin runs the platform', async () => {
    const repo = createRepository(OWNER)
    const forbidden = { code: 'FORBIDDEN' }

    await expect(repo.createGroup('Quarteto Aurora')).rejects.toMatchObject(forbidden)
    await expect(repo.addOwner(VOCAL_LIVRE, PAULA)).rejects.toMatchObject(forbidden)
    await expect(repo.promoteToOwner(VOCAL_LIVRE, LU)).rejects.toMatchObject(forbidden)
    await expect(repo.demoteOwner(VOCAL_LIVRE, BRUNO)).rejects.toMatchObject(forbidden)
  })
})
