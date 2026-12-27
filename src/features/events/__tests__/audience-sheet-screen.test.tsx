import { fireEvent, screen, waitFor } from '@testing-library/react-native'

import { mockBackend } from '@/shared/mock-backend'

import { scheduleRepository } from '../api'
import { EditItemScreen, NewItemScreen } from '../components/item-editor-screen'
import { renderAs } from './render-as'

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() }
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }))
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}))

const OWNER = 2
const BRUNO = { email: 'bruno.reis@example.com' }
/** Saída Manaus: its Participants Bruno, Matias, Jacque and Lu; Cantores are Jacque and Lu. */
const MANAUS = 3
/** Passagem de som, with no Field of people. */
const PASSAGEM = 6
/** Translado de volta, with Carro 1 - EC (Matias, Lu and Seu Raimundo). */
const TRANSLADO = 8

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }))
const audienceOf = async (itemId: number) => {
  const { generalInfo, timeline } = await mockBackend.schedule(BRUNO, MANAUS)
  return [...generalInfo, ...timeline.flatMap((d) => d.items)].find((i) => i.id === itemId)!
    .audience
}

beforeEach(() => mockRouter.back.mockClear())

describe('"Quem vê" in the item editor', () => {
  it('chooses with the chips: a Team copies who of it goes, once; someone is taken out with ×', async () => {
    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={PASSAGEM} />)

    const todos = await screen.findByRole('switch', { name: 'Todos que vão, 4 pessoas' })
    expect(todos).toBeChecked()
    expect(screen.getByText('4 de 4 vão')).toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('switch', { name: 'Cantores' }))
    // Copied whole, the Team's chip is done: it takes no one out.
    expect(screen.getByRole('switch', { name: 'Cantores' })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'Cantores' })).toBeDisabled()
    expect(screen.getByRole('switch', { name: /^Todos que vão/ })).not.toBeChecked()
    expect(screen.getByText('2 de 4 vão')).toBeOnTheScreen()
    expect(screen.getByText('Jacque ×')).toBeOnTheScreen()

    await press('Tirar Lu Andrade de Quem vê')
    expect(screen.getByRole('switch', { name: 'Cantores' })).not.toBeChecked()
    expect(screen.getByRole('switch', { name: 'Cantores' })).toBeEnabled()
    expect(screen.getByText('1 de 4 vão')).toBeOnTheScreen()

    await press('Tirar Jacque Moreira de Quem vê')
    expect(screen.getByText('0 de 4 vão')).toBeOnTheScreen()
    await press('Salvar')
    expect(screen.getByText('Escolha quem vê, ou marque Todos.')).toBeOnTheScreen()
    expect(mockRouter.back).not.toHaveBeenCalled()

    await fireEvent.press(screen.getByRole('switch', { name: /^Todos que vão/ }))
    expect(screen.getByText('4 de 4 vão')).toBeOnTheScreen()
    expect(screen.queryByText('Escolha quem vê, ou marque Todos.')).toBeNull()
  })

  it('adds someone avulso with "+ pessoa", counting before applying', async () => {
    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={PASSAGEM} />)

    await fireEvent.press(await screen.findByRole('switch', { name: 'Cantores' }))
    await press('+ pessoa')
    expect(screen.getByRole('radio', { name: /^Escolher pessoas/ })).toBeChecked()
    expect(screen.getByText('2 pessoas veem')).toBeOnTheScreen()
    expect(
      screen.getByText(/Quem estiver num Field de pessoas do item também vê/),
    ).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Copiar Cantores · 2' })).toBeDisabled()
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Matias Costa' }))
    expect(screen.getByText('3 pessoas veem')).toBeOnTheScreen()
    await press('Aplicar')

    expect(screen.getByText('3 de 4 vão')).toBeOnTheScreen()
    expect(screen.getByText('Matias ×')).toBeOnTheScreen()
    await press('Salvar')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    expect(await audienceOf(PASSAGEM)).toEqual({ kind: 'SELECTED', userIds: [3, 4, 5] })
  })

  it('cannot apply a chosen list with nobody in it', async () => {
    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={TRANSLADO} />)

    await screen.findByRole('button', { name: '+ pessoa' })
    await press('+ pessoa')
    await fireEvent.press(screen.getByRole('radio', { name: /^Escolher pessoas/ }))
    expect(screen.getByRole('button', { name: 'Aplicar' })).toBeDisabled()
  })

  it('counts whoever is in a Field of people once, on top of the chosen', async () => {
    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={TRANSLADO} />)

    await screen.findByRole('button', { name: '+ pessoa' })
    await press('+ pessoa')
    await fireEvent.press(screen.getByRole('radio', { name: /^Escolher pessoas/ }))
    expect(screen.getByText('2 pessoas veem')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Lu Andrade' }))
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Jacque Moreira' }))

    expect(screen.getByText('3 pessoas veem')).toBeOnTheScreen()
  })

  it('leaves the Audience as it was when the sheet is closed without applying', async () => {
    await mockBackend.updateItem(BRUNO, MANAUS, PASSAGEM, {
      audience: { kind: 'SELECTED', userIds: [3] },
    })
    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={PASSAGEM} />)

    expect(await screen.findByText('1 de 4 vão')).toBeOnTheScreen()
    await press('+ pessoa')
    await fireEvent.press(screen.getByRole('radio', { name: /^Todos que vão/ }))
    // The overlay behind the sheet, which the sheet's modal view hides from the accessibility tree.
    await fireEvent.press(screen.getByLabelText('Fechar', { includeHiddenElements: true }))

    expect(screen.getByText('1 de 4 vão')).toBeOnTheScreen()
    expect(screen.getByText('Matias ×')).toBeOnTheScreen()
  })

  it('creates an item for "Todos que vão" by default', async () => {
    await renderAs(OWNER, <NewItemScreen eventId={MANAUS} />)

    await fireEvent.changeText(await screen.findByLabelText('Nome do item'), 'Jantar')
    expect(await screen.findByRole('switch', { name: 'Todos que vão, 4 pessoas' })).toBeChecked()
    await press('Salvar')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    const { generalInfo } = await mockBackend.schedule(BRUNO, MANAUS)
    expect(generalInfo.find((i) => i.name === 'Jantar')?.audience).toEqual({ kind: 'ALL' })
  })

  /** "Novo item" named, for the Cantores. */
  const newForCantores = async (name: string) => {
    await renderAs(OWNER, <NewItemScreen eventId={MANAUS} />)
    await fireEvent.changeText(await screen.findByLabelText('Nome do item'), name)
    await fireEvent.press(await screen.findByRole('switch', { name: 'Cantores' }))
  }
  const itemsNamed = async (name: string) =>
    (await mockBackend.schedule(BRUNO, MANAUS)).generalInfo.filter((i) => i.name === name)

  it('publishes a new item only after its chosen list is saved', async () => {
    const update = jest.spyOn(mockBackend, 'updateItem')
    const publish = jest.spyOn(mockBackend, 'publishItem')
    await newForCantores('Aquecimento')
    await press('Publicar')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    expect(await itemsNamed('Aquecimento')).toMatchObject([
      { state: 'PUBLISHED', audience: { kind: 'SELECTED', userIds: [4, 5] } },
    ])
    expect(update.mock.invocationCallOrder[0]).toBeLessThan(publish.mock.invocationCallOrder[0])
    update.mockRestore()
    publish.mockRestore()
  })

  it('says the new item may be for "Todos" when its list fails to save, publishing nothing', async () => {
    const update = jest.spyOn(mockBackend, 'updateItem').mockRejectedValueOnce(new Error('offline'))
    await newForCantores('Vocalize')
    await press('Publicar')

    expect(
      await screen.findByText(
        'O item foi criado, mas Quem vê não foi salvo e pode estar em Todos. Por enquanto só os Owners veem o item. Tente de novo.',
      ),
    ).toBeOnTheScreen()
    expect(mockRouter.back).not.toHaveBeenCalled()
    expect(await itemsNamed('Vocalize')).toMatchObject([
      { state: 'DRAFT', audience: { kind: 'ALL' } },
    ])

    // Failing again on the way, it still says so.
    update.mockRejectedValueOnce(new Error('offline'))
    await press('Publicar')
    await waitFor(() => expect(update).toHaveBeenCalledTimes(2))
    expect(await screen.findByText(/não foi salvo e pode estar em Todos/)).toBeOnTheScreen()

    await press('Publicar')
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    expect(await itemsNamed('Vocalize')).toMatchObject([
      { state: 'PUBLISHED', audience: { kind: 'SELECTED', userIds: [4, 5] } },
    ])
    update.mockRestore()
  })

  it('shows who sees the item before publishing when another Owner changed it meanwhile', async () => {
    const { id } = await mockBackend.createItem(BRUNO, MANAUS, { name: 'Coletiva' })
    await mockBackend.updateItem(BRUNO, MANAUS, id, {
      audience: { kind: 'SELECTED', userIds: [3] },
    })
    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={id} />)
    expect(await screen.findByText('1 de 4 vão')).toBeOnTheScreen()

    await mockBackend.updateItem(BRUNO, MANAUS, id, { audience: { kind: 'ALL' } })
    await press('Publicar')

    expect(await screen.findByText(/^Quem vê mudou: agora todos que vão veem/)).toBeOnTheScreen()
    expect(screen.getByText('4 de 4 vão')).toBeOnTheScreen()
    expect(await itemsNamed('Coletiva')).toMatchObject([{ state: 'DRAFT' }])

    await press('Publicar')
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    expect(await itemsNamed('Coletiva')).toMatchObject([{ state: 'PUBLISHED' }])
  })

  it('offers "Quem vê" only once told who sees the item, and a save meanwhile leaves it as it was', async () => {
    const audience = { kind: 'SELECTED' as const, userIds: [3] }
    await mockBackend.updateItem(BRUNO, MANAUS, PASSAGEM, { audience })
    const told = await scheduleRepository.get(MANAUS)
    const untold = {
      ...told,
      timeline: told.timeline.map((d) => ({
        ...d,
        items: d.items.map(({ audience: _, ...item }) => item),
      })),
    }
    const get = jest.spyOn(scheduleRepository, 'get').mockResolvedValue(untold)
    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={PASSAGEM} />)

    await fireEvent.changeText(await screen.findByLabelText('Nome do item'), 'Som')
    expect(
      await screen.findByText('Quem vê aparece quando o app ler o item de novo.'),
    ).toBeOnTheScreen()
    expect(screen.queryByRole('switch', { name: /^Todos que vão/ })).toBeNull()
    await press('Salvar')
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    get.mockRestore()

    expect(await audienceOf(PASSAGEM)).toEqual(audience)
  })

  // Last: it takes Matias out of Saída Manaus.
  it('marks someone chosen who left the Event meanwhile, to be taken out before saving', async () => {
    await mockBackend.updateItem(BRUNO, MANAUS, PASSAGEM, {
      audience: { kind: 'SELECTED', userIds: [3, 4] },
    })
    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={PASSAGEM} />)
    expect(await screen.findByText('2 de 4 vão')).toBeOnTheScreen()

    // Matias leaves the Event while the editor is open.
    await mockBackend.removeParticipant(BRUNO, MANAUS, 3)
    await fireEvent.press(screen.getByRole('switch', { name: 'Cantores' }))
    await press('Salvar')

    expect(
      await screen.findByText(
        'Alguém escolhido em Quem vê não vai mais ao Event. Tire a pessoa marcada e salve de novo.',
      ),
    ).toBeOnTheScreen()
    expect(mockRouter.back).not.toHaveBeenCalled()
    expect(await screen.findByText('Matias · não vai ×')).toBeOnTheScreen()
    expect(screen.getByText('2 de 3 vão')).toBeOnTheScreen()

    await press('Tirar Matias Costa de Quem vê, não vai mais ao Event')
    expect(screen.queryByText('Matias · não vai ×')).toBeNull()
    await press('Salvar')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    expect(await audienceOf(PASSAGEM)).toEqual({ kind: 'SELECTED', userIds: [4, 5] })
  })
})
