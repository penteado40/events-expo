import { notifyManager } from '@tanstack/react-query'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'

import { networkError } from '@/shared/lib/api-error'
import { mockBackend } from '@/shared/mock-backend'

import { itemsRepository, scheduleRepository } from '../api'
import { EditItemScreen, NewItemScreen } from '../components/item-editor-screen'
import * as itemWrites from '../hooks/use-item-writes'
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
/** Saída Manaus: published, its Participants Bruno, Matias, Jacque and Lu. */
const MANAUS = 3
/** Translado de volta, Sunday 00:40, with Carro 1 - EC (Matias, Lu and Seu Raimundo). */
const TRANSLADO = 8
const LU = 5

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }))
const fieldsOf = async (itemId: number) => {
  const { generalInfo, timeline } = await mockBackend.schedule(BRUNO, MANAUS)
  return [...generalInfo, ...timeline.flatMap((d) => d.items)].find((i) => i.id === itemId)!.fields
}

beforeEach(() => mockRouter.back.mockClear())

describe('a Field of people in the item editor', () => {
  it('writes a note, shows the notes to everyone, adds a loose name and a Participant, and takes someone out', async () => {
    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={TRANSLADO} />)

    await fireEvent.changeText(await screen.findByLabelText('Nota de Lu Andrade'), 'janela')
    expect(screen.getByText('SEM LOGIN')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('radio', { name: 'Todos no item' }))
    expect(screen.getByRole('radio', { name: 'Todos no item' })).toBeChecked()
    await press('Adicionar nome solto a Carro 1 - EC')
    await fireEvent.changeText(screen.getByLabelText('Nome solto'), ' Dona Célia ')
    await press('Adicionar nome solto')
    await press('Tirar Seu Raimundo')
    await press('Adicionar Participant a Carro 1 - EC')
    await fireEvent.press(await screen.findByRole('button', { name: 'Adicionar Jacque Moreira' }))
    await press('Salvar')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    expect(await fieldsOf(TRANSLADO)).toEqual([
      expect.objectContaining({
        name: 'Carro 1 - EC',
        personalNotesVisibility: 'ALL',
        people: [
          expect.objectContaining({ name: 'Matias Costa', personalNote: 'dirigindo' }),
          expect.objectContaining({ name: 'Lu Andrade', personalNote: 'janela' }),
          expect.objectContaining({ userId: null, name: 'Dona Célia', personalNote: null }),
          expect.objectContaining({ userId: 4, name: 'Jacque Moreira' }),
        ],
      }),
    ])
  })

  it('marks who left the Event as "fora do Event", and takes them out', async () => {
    await mockBackend.removeParticipant(BRUNO, MANAUS, LU)
    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={TRANSLADO} />)

    expect(await screen.findByText('fora do Event')).toBeOnTheScreen()
    await press('Tirar Lu Andrade')
    expect(screen.queryByText('fora do Event')).not.toBeOnTheScreen()
    await press('Salvar')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    const [carro] = await fieldsOf(TRANSLADO)
    expect(carro.type === 'PEOPLE' && carro.people.map((p) => p.name)).not.toContain('Lu Andrade')
    await mockBackend.addParticipant(BRUNO, MANAUS, LU)
  })

  it('creates an item with a Field of people, its loose name, notes only for each one', async () => {
    await renderAs(OWNER, <NewItemScreen eventId={MANAUS} />)

    await fireEvent.changeText(await screen.findByLabelText('Nome do item'), 'Ida ao teatro')
    await press('+ Field de pessoas')
    await fireEvent.changeText(screen.getByLabelText('Nome do Field'), 'Van')
    expect(screen.getByRole('radio', { name: 'Cada um a sua' })).toBeChecked()
    await press('Adicionar nome solto a Van')
    await fireEvent.changeText(screen.getByLabelText('Nome solto'), 'Seu Raimundo')
    await press('Adicionar nome solto')
    await fireEvent.changeText(screen.getByLabelText('Nota de Seu Raimundo'), 'motorista')
    await press('Salvar')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    const { generalInfo } = await mockBackend.schedule(BRUNO, MANAUS)
    const ida = generalInfo.find((i) => i.name === 'Ida ao teatro')!
    expect(ida.fields).toEqual([
      expect.objectContaining({
        type: 'PEOPLE',
        name: 'Van',
        personalNotesVisibility: 'PRIVATE',
        people: [
          { userId: null, name: 'Seu Raimundo', personalNote: 'motorista', outOfEvent: false },
        ],
      }),
    ])
    await mockBackend.deleteItem(BRUNO, MANAUS, ida.id)
  })
})

describe('linking a loose name to a Participant (PROJ-232)', () => {
  /** Another item with Seu Raimundo, Cancelled: the link reaches it too. */
  const PASSAGEM = 6
  const JACQUE = 4
  const peopleOf = async (itemId: number) =>
    (await fieldsOf(itemId)).flatMap((f) =>
      f.type === 'PEOPLE' ? f.people.map((p) => p.name) : [],
    )
  let carro: number
  let van: number

  beforeEach(async () => {
    const [field] = await fieldsOf(TRANSLADO)
    carro = field.id
    const people = [{ userId: 3 }, { userId: LU }, { name: 'Seu Raimundo' }]
    await mockBackend.updateField(BRUNO, MANAUS, TRANSLADO, carro, { people })
    const added = await mockBackend.addField(BRUNO, MANAUS, PASSAGEM, {
      type: 'PEOPLE',
      name: 'Van',
      people: [{ name: 'Seu Raimundo' }],
    })
    van = added.id
    await mockBackend.cancelItem(BRUNO, MANAUS, PASSAGEM)
  })
  afterEach(async () => {
    await mockBackend.uncancelItem(BRUNO, MANAUS, PASSAGEM)
    await mockBackend.deleteField(BRUNO, MANAUS, PASSAGEM, van)
  })

  it('shows every item it changes, links at once, and saving then keeps the person', async () => {
    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={TRANSLADO} />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Vincular Seu Raimundo a uma pessoa' }),
    )
    expect(screen.queryByRole('button', { name: 'Vincular a Tiago Souza' })).toBeNull()
    await press('Vincular a Jacque Moreira')
    expect(
      screen.getByText('Seu Raimundo vira Jacque Moreira em 2 itens deste Event:'),
    ).toBeOnTheScreen()
    expect(screen.getByText('Passagem de som')).toBeOnTheScreen()
    expect(screen.getByText('CANCELADO')).toBeOnTheScreen()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Vincular' })).toBeEnabled())
    await press('Vincular')

    await waitFor(() => expect(screen.queryByText('SEM LOGIN')).toBeNull())
    expect(await peopleOf(PASSAGEM)).toEqual(['Jacque Moreira'])
    await press('Adicionar nome solto a Carro 1 - EC')
    await fireEvent.changeText(screen.getByLabelText('Nome solto'), 'Dona Célia')
    await press('Adicionar nome solto')
    await press('Salvar')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    expect(await peopleOf(TRANSLADO)).toEqual([
      'Matias Costa',
      'Lu Andrade',
      'Jacque Moreira',
      'Dona Célia',
    ])
  })

  it('keeps a link made on another device when an editor opened before it saves', async () => {
    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={TRANSLADO} />)
    await screen.findByText('Seu Raimundo')
    await mockBackend.linkLooseName(BRUNO, MANAUS, { name: 'Seu Raimundo', userId: JACQUE })

    await press('Tirar Lu Andrade')
    await press('Salvar')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    expect(await peopleOf(TRANSLADO)).toEqual(['Matias Costa', 'Jacque Moreira'])
  })

  it('keeps the rest of what was changed elsewhere, both when linking and when saving people', async () => {
    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={TRANSLADO} />)
    await screen.findByText('Seu Raimundo')
    await mockBackend.updateItem(BRUNO, MANAUS, TRANSLADO, { name: 'Volta' })
    const gate = await mockBackend.addField(BRUNO, MANAUS, TRANSLADO, {
      type: 'TEXT',
      name: 'Portão',
      value: 'B',
    })

    await press('Vincular Seu Raimundo a uma pessoa')
    await press('Vincular a Jacque Moreira')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Vincular' })).toBeEnabled())
    await press('Vincular')
    await waitFor(() => expect(screen.queryByText('SEM LOGIN')).toBeNull())
    await mockBackend.updateField(BRUNO, MANAUS, TRANSLADO, gate.id, { value: 'C' })
    await press('Tirar Lu Andrade')
    await press('Salvar')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    expect(await peopleOf(TRANSLADO)).toEqual(['Matias Costa', 'Jacque Moreira'])
    expect((await fieldsOf(TRANSLADO)).map((f) => f.type === 'TEXT' && f.value)).toContain('C')
    const { timeline } = await mockBackend.schedule(BRUNO, MANAUS)
    expect(timeline.flatMap((d) => d.items).map((i) => i.name)).toContain('Volta')
    await mockBackend.updateItem(BRUNO, MANAUS, TRANSLADO, { name: 'Translado de volta' })
    await mockBackend.deleteField(BRUNO, MANAUS, TRANSLADO, gate.id)
  })

  it('saves nothing when the editor is closed while the item is read again', async () => {
    const { unmount } = await renderAs(
      OWNER,
      <EditItemScreen eventId={MANAUS} itemId={TRANSLADO} />,
    )
    await screen.findByText('Seu Raimundo')
    const read = scheduleRepository.get
    let closed = false
    jest.spyOn(scheduleRepository, 'get').mockImplementationOnce(async (eventId) => {
      await unmount()
      closed = true
      return read(eventId)
    })
    const write = jest.spyOn(itemsRepository, 'updateField')

    await press('Tirar Lu Andrade')
    await press('Salvar')

    expect(closed).toBe(true)
    expect(write).not.toHaveBeenCalled()
    expect(mockRouter.back).not.toHaveBeenCalled()
    jest.restoreAllMocks()
  })

  it('writes only what is left when saving again after a save that failed halfway', async () => {
    const obs = await mockBackend.addField(BRUNO, MANAUS, TRANSLADO, {
      type: 'TEXT',
      name: 'Obs',
      value: 'x',
    })
    // As in the app: the screens hear of a read after whoever waited for it (jest.setup is sync).
    notifyManager.setScheduler((callback) => setTimeout(callback, 0))
    try {
      await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={TRANSLADO} />)
      await screen.findByText('Seu Raimundo')
      await mockBackend.updateItem(BRUNO, MANAUS, TRANSLADO, { name: 'Volta' })
      jest.spyOn(itemsRepository, 'updateField').mockRejectedValueOnce(new Error('offline'))
      const remove = jest.spyOn(itemsRepository, 'removeField')

      await press('Apagar Obs')
      await press('Tirar Lu Andrade')
      await press('Salvar')
      await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled())
      expect(mockRouter.back).not.toHaveBeenCalled()
      await press('Salvar')

      await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
      expect(remove).toHaveBeenCalledTimes(1)
      expect((await fieldsOf(TRANSLADO)).map((f) => f.id)).not.toContain(obs.id)
      expect(await peopleOf(TRANSLADO)).toEqual(['Matias Costa', 'Seu Raimundo'])
    } finally {
      notifyManager.setScheduler((callback) => callback())
      jest.restoreAllMocks()
      await mockBackend.updateItem(BRUNO, MANAUS, TRANSLADO, { name: 'Translado de volta' })
    }
  })

  it('writes nothing after a failed save until the item is read again', async () => {
    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={TRANSLADO} />)
    await screen.findByText('Seu Raimundo')
    await press('+ Field de texto')
    await fireEvent.changeText(screen.getAllByLabelText('Nome do Field').at(-1)!, 'Um')
    await press('+ Field de texto')
    await fireEvent.changeText(screen.getAllByLabelText('Nome do Field').at(-1)!, 'Dois')
    const add = itemsRepository.addField
    const adding = jest.spyOn(itemsRepository, 'addField')
    adding.mockImplementationOnce(add).mockRejectedValueOnce(networkError())
    const reading = jest.spyOn(scheduleRepository, 'get').mockRejectedValue(networkError())

    await press('Salvar')
    await press('Salvar')
    expect(adding).toHaveBeenCalledTimes(2)
    expect(screen.getByText(networkError().message)).toBeOnTheScreen()
    reading.mockRestore()
    await press('Salvar')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    const added = (await fieldsOf(TRANSLADO)).filter((f) => f.type === 'TEXT')
    expect(added.map((f) => f.name)).toEqual(['Um', 'Dois'])
    jest.restoreAllMocks()
    for (const { id } of added) await mockBackend.deleteField(BRUNO, MANAUS, TRANSLADO, id)
  })

  describe('with Personal notes (PROJ-204)', () => {
    const writeNotes = async (
      inCarro: string | null,
      inVan: string | null,
      ofLu: string | null = null,
    ) => {
      await mockBackend.updateField(BRUNO, MANAUS, TRANSLADO, carro, {
        people: [
          { userId: 3 },
          { userId: LU, personalNote: ofLu },
          { name: 'Seu Raimundo', personalNote: inCarro },
        ],
      })
      await mockBackend.uncancelItem(BRUNO, MANAUS, PASSAGEM)
      await mockBackend.updateField(BRUNO, MANAUS, PASSAGEM, van, {
        people: [{ name: 'Seu Raimundo', personalNote: inVan }],
      })
      await mockBackend.cancelItem(BRUNO, MANAUS, PASSAGEM)
    }
    const openLink = async (person: string) => {
      await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={TRANSLADO} />)
      await fireEvent.press(
        await screen.findByRole('button', { name: 'Vincular Seu Raimundo a uma pessoa' }),
      )
      await press(`Vincular a ${person}`)
      await waitFor(() => expect(screen.getByRole('button', { name: 'Vincular' })).toBeEnabled())
    }

    it('shows each note and warns that the person will read them', async () => {
      await writeNotes('chega às 6h', 'leva as malas')
      await openLink('Jacque Moreira')

      expect(screen.getByText('Nota: chega às 6h')).toBeOnTheScreen()
      expect(screen.getByText('Nota: leva as malas')).toBeOnTheScreen()
      expect(
        screen.getByText(
          'As notas de Seu Raimundo passam para Jacque Moreira, que vai poder lê-las.',
        ),
      ).toBeOnTheScreen()
    })

    it('speaks of the only note', async () => {
      await writeNotes(null, 'leva as malas')
      await openLink('Jacque Moreira')

      expect(screen.getAllByText(/^Nota: /)).toHaveLength(1)
      expect(
        screen.getByText('A nota de Seu Raimundo passa para Jacque Moreira, que vai poder lê-la.'),
      ).toBeOnTheScreen()
    })

    it('says nothing of notes when there are none', async () => {
      await writeNotes(null, null)
      await openLink('Jacque Moreira')

      expect(screen.queryByText(/^Nota: |lê-las?/)).toBeNull()
    })

    it.each([
      ['has a note', 'chega às 6h', 'sai e a nota dele se junta à que já houver.'],
      ['has none, only in another item', null, 'só sai.'],
    ])('says what becomes of the name where the person already is: it %s', async (_, note, end) => {
      await writeNotes(note, 'leva as malas')
      await openLink('Lu Andrade')

      expect(
        screen.getByText(`No Field em que Lu Andrade já está, o nome solto ${end}`, {
          exact: false,
        }),
      ).toBeOnTheScreen()
    })

    it('shows both notes in the editor where the person already was', async () => {
      await writeNotes('chega às 6h', null, 'janela')
      await openLink('Lu Andrade')
      await press('Vincular')

      await waitFor(() =>
        expect(screen.getByLabelText('Nota de Lu Andrade').props.value).toBe('janela\nchega às 6h'),
      )
      expect(screen.getByLabelText('Nota de Lu Andrade').props.multiline).toBe(true)
    })

    it('says that two notes do not fit in one, and links nothing', async () => {
      await writeNotes('x'.repeat(300), null, 'y'.repeat(300))
      await openLink('Lu Andrade')
      await press('Vincular')

      expect(
        await screen.findByText(
          'As notas dos dois juntas passam de 500 caracteres. Encurte uma delas e vincule de novo.',
        ),
      ).toBeOnTheScreen()
      expect(await peopleOf(TRANSLADO)).toContain('Seu Raimundo')
    })
  })

  it('says why it was refused, and links nothing', async () => {
    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={TRANSLADO} />)
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Vincular Seu Raimundo a uma pessoa' }),
    )
    await press('Vincular a Jacque Moreira')
    await mockBackend.removeParticipant(BRUNO, MANAUS, JACQUE)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Vincular' })).toBeEnabled())
    await press('Vincular')

    expect(
      await screen.findByText(
        'Jacque Moreira não vai mais ao Event. Volte e escolha outra pessoa.',
      ),
    ).toBeOnTheScreen()
    expect(await peopleOf(TRANSLADO)).toContain('Seu Raimundo')
    await mockBackend.addParticipant(BRUNO, MANAUS, JACQUE)
  })
})

describe('the item editor where the events-api has no Highlight nor Personal notes yet', () => {
  afterEach(() => jest.restoreAllMocks())

  it('offers neither "no Resumo" nor notes, only the people of a Field of people', async () => {
    jest.spyOn(itemWrites, 'highlightAvailable').mockReturnValue(false)
    jest.spyOn(itemWrites, 'itemHighlightAvailable').mockReturnValue(false)
    jest.spyOn(itemWrites, 'personalNotesAvailable').mockReturnValue(false)

    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={TRANSLADO} />)

    expect(await screen.findByText('Matias Costa')).toBeOnTheScreen()
    expect(screen.queryByLabelText('Nota de Matias Costa')).toBeNull()
    expect(screen.queryByRole('radio', { name: 'Todos no item' })).toBeNull()
    expect(screen.queryByRole('switch', { name: /no Resumo/ })).toBeNull()
    expect(screen.getByText('Quem está neste Field passa a ver o item.')).toBeOnTheScreen()
  })
})
