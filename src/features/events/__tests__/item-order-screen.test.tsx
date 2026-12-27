import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import { AccessibilityInfo } from 'react-native'

import { networkError } from '@/shared/lib/api-error'
import { mockBackend } from '@/shared/mock-backend'

import { itemsRepository } from '../api'
import { ItemOrderScreen } from '../components/item-order-screen'
import { TimelineScreen } from '../components/timeline-screen'
import { renderAs } from './render-as'

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() }
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }))

const OWNER = 2
const VIEWER = 5
const BRUNO = { email: 'bruno.reis@example.com' }
/** Saída Manaus, its General info in the order "O que levar", "Contatos". */
const MANAUS = 3
const O_QUE_LEVAR = 1
const CONTATOS = 12
/** Saturday's Show, at 19:00. */
const SHOW = 5
/** Festival de Verão: Cancelled. */
const FESTIVAL = 5

/** Both screens, as the stack keeps them: the Timeline under the order. */
const both = (
  <>
    <TimelineScreen eventId={MANAUS} />
    <ItemOrderScreen eventId={MANAUS} />
  </>
)
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }))
const generalInfo = async () =>
  (await mockBackend.schedule(BRUNO, MANAUS)).generalInfo.map((item) => item.id)
/** The Timeline's rows of the General info, as they are read out. */
const timelineRows = () =>
  screen
    .getAllByRole('button', { name: /^(O que levar|Contatos)/ })
    .map((row) => String(row.props.accessibilityLabel).split(',')[0])

/** Drags the row of `id` by `dy`, every row 47 px tall. */
async function drag(id: number, dy: number, { drop = true } = {}) {
  for (const handle of screen.getAllByTestId(/^drag-/)) {
    await fireEvent(handle, 'layout', { nativeEvent: { layout: { height: 47 } } })
  }
  const handle = () => screen.getByTestId(`drag-${id}`)
  await fireEvent(handle(), 'responderGrant', { nativeEvent: { pageY: 300 } })
  await fireEvent(handle(), 'responderMove', { nativeEvent: { pageY: 300 + dy } })
  if (drop) await fireEvent(handle(), 'responderRelease', { nativeEvent: { pageY: 300 + dy } })
}

let live: number
beforeAll(async () => {
  live = (
    await mockBackend.createItem(BRUNO, MANAUS, {
      name: 'Live no Instagram',
      date: '2026-11-21',
      time: '19:00',
    })
  ).id
})
beforeEach(async () => {
  jest.restoreAllMocks()
  mockRouter.back.mockClear()
  mockRouter.push.mockClear()
  await mockBackend.orderItems(BRUNO, MANAUS, { itemIds: [O_QUE_LEVAR, CONTATOS] })
})

describe('ItemOrderScreen', () => {
  it('shows only what the time does not decide, each with its place in the group', async () => {
    await renderAs(OWNER, <ItemOrderScreen eventId={MANAUS} />)

    expect(await screen.findByLabelText('O que levar, 1 de 2')).toBeOnTheScreen()
    expect(screen.getByLabelText('19:00, Show, 1 de 2')).toBeOnTheScreen()
    expect(screen.getByLabelText('19:00, Live no Instagram, 2 de 2')).toBeOnTheScreen()
    // Alone at its time, and alone with no time.
    expect(screen.queryByText('Passagem de som')).toBeNull()
    expect(screen.queryByText('Almoço')).toBeNull()
  })

  it('saves the dragged order, on the Timeline before the API answers', async () => {
    let answer = () => {}
    const write = itemsRepository.orderItems
    jest.spyOn(itemsRepository, 'orderItems').mockImplementation(async (...args) => {
      await new Promise<void>((resolve) => (answer = resolve))
      return write(...args)
    })
    const { client } = await renderAs(OWNER, both)
    await screen.findByLabelText('O que levar, 1 de 2')

    await drag(O_QUE_LEVAR, 40)
    expect(screen.getByLabelText('Contatos, 1 de 2')).toBeOnTheScreen()
    expect(timelineRows()).toEqual(['O que levar', 'Contatos'])
    await press('Salvar ordem')

    expect(mockRouter.back).toHaveBeenCalled()
    await waitFor(() => expect(timelineRows()).toEqual(['Contatos', 'O que levar']))
    expect(await generalInfo()).toEqual([O_QUE_LEVAR, CONTATOS])
    // Another order waits for this one: the two could arrive the wrong way round.
    expect(screen.getByRole('button', { name: 'Salvar ordem' })).toBeDisabled()

    await act(async () => answer())
    await waitFor(() => expect(client.isMutating()).toBe(0))
    expect(await generalInfo()).toEqual([CONTATOS, O_QUE_LEVAR])
    expect(timelineRows()).toEqual(['Contatos', 'O que levar'])
    expect(itemsRepository.orderItems).toHaveBeenCalledTimes(1)
  })

  it('goes back to the saved order, saying so, when the save fails', async () => {
    jest.spyOn(itemsRepository, 'orderItems').mockRejectedValue(networkError())
    const { client } = await renderAs(OWNER, both)
    await screen.findByLabelText('O que levar, 1 de 2')

    await drag(CONTATOS, -40)
    await press('Salvar ordem')

    expect(
      await screen.findByText(
        'Não deu para salvar a ordem. Não foi possível conectar. Verifique sua internet e tente de novo.',
      ),
    ).toBeOnTheScreen()
    expect(timelineRows()).toEqual(['O que levar', 'Contatos'])
    // What the device keeps was never in the unsaved order.
    const kept = client.getQueryData<{ generalInfo: { id: number }[] }>([
      'events',
      MANAUS,
      'schedule',
    ])
    expect(kept?.generalInfo.map((item) => item.id)).toEqual([O_QUE_LEVAR, CONTATOS])

    // Pulling to refresh reads what stands now: the notice has nothing more to say.
    await act(async () =>
      screen.getAllByTestId('timeline-scroll')[0].props.refreshControl.props.onRefresh(),
    )
    expect(screen.queryByText(/^Não deu para salvar/)).toBeNull()
  })

  it('sends the same order again on "Tentar de novo"', async () => {
    jest.spyOn(itemsRepository, 'orderItems').mockRejectedValueOnce(networkError())
    const { client } = await renderAs(OWNER, both)
    await screen.findByLabelText('O que levar, 1 de 2')
    await drag(CONTATOS, -40)
    await press('Salvar ordem')
    await screen.findByText(/^Não deu para salvar/)

    await press('Tentar de novo')

    await waitFor(() => expect(client.isMutating()).toBe(0))
    expect(await generalInfo()).toEqual([CONTATOS, O_QUE_LEVAR])
    expect(timelineRows()).toEqual(['Contatos', 'O que levar'])
    expect(screen.queryByText(/^Não deu para salvar/)).toBeNull()
  })

  it('forgets an order that failed twice once another is saved', async () => {
    jest
      .spyOn(itemsRepository, 'orderItems')
      .mockRejectedValueOnce(networkError())
      .mockRejectedValueOnce(networkError())
    const { client } = await renderAs(OWNER, both)
    await screen.findByLabelText('O que levar, 1 de 2')
    await drag(CONTATOS, -40)
    await press('Salvar ordem')
    await screen.findByText(/^Não deu para salvar/)
    await press('Tentar de novo')
    await screen.findByText(/^Não deu para salvar/)

    await press('Salvar ordem')

    await waitFor(() => expect(client.isMutating()).toBe(0))
    // Left in the cache, it would come back, and its "Tentar de novo" write over the saved order.
    expect(client.getMutationCache().findAll({ status: 'error' })).toHaveLength(0)
    expect(screen.queryByText(/^Não deu para salvar/)).toBeNull()
  })

  it('shows what another Owner added meanwhile when the order no longer fits', async () => {
    await renderAs(OWNER, both)
    await screen.findByLabelText('O que levar, 1 de 2')
    const { id } = await mockBackend.createItem(BRUNO, MANAUS, { name: 'Voltagem' })
    try {
      await drag(O_QUE_LEVAR, 40)
      await press('Salvar ordem')

      expect(
        await screen.findByText(/^Não deu para salvar a ordem\. Alguém mudou/),
      ).toBeOnTheScreen()
      // Read again: on the Timeline and among the rows to order.
      expect(await screen.findAllByText('Voltagem')).toHaveLength(2)
      expect(timelineRows()).toEqual(['O que levar', 'Contatos'])
      // Sent again as it was, it would be refused again.
      expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull()
    } finally {
      await mockBackend.deleteItem(BRUNO, MANAUS, id)
    }
  })

  it('never takes an item out of its group, nor writes an order that did not change', async () => {
    const write = jest.spyOn(itemsRepository, 'orderItems')
    await renderAs(OWNER, <ItemOrderScreen eventId={MANAUS} />)
    await screen.findByLabelText('O que levar, 1 de 2')

    await drag(CONTATOS, 900)
    await drag(SHOW, -900)

    expect(screen.getByLabelText('Contatos, 2 de 2')).toBeOnTheScreen()
    expect(screen.getByLabelText('19:00, Show, 1 de 2')).toBeOnTheScreen()
    await press('Salvar ordem')
    expect(write).not.toHaveBeenCalled()
  })

  it('leaves the row where it was when the system takes the touch away', async () => {
    await renderAs(OWNER, <ItemOrderScreen eventId={MANAUS} />)
    await screen.findByLabelText('O que levar, 1 de 2')

    await drag(O_QUE_LEVAR, 40, { drop: false })
    await fireEvent(screen.getByTestId(`drag-${O_QUE_LEVAR}`), 'responderTerminate', {})

    expect(screen.getByLabelText('O que levar, 1 de 2')).toBeOnTheScreen()
  })

  it('moves by the screen reader’s actions, saying the new place', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility')
    const { client } = await renderAs(OWNER, <ItemOrderScreen eventId={MANAUS} />)
    const row = await screen.findByLabelText('19:00, Live no Instagram, 2 de 2')
    expect(row.props.accessibilityActions).toEqual([{ name: 'moveUp', label: 'Mover para cima' }])

    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'moveUp' } })

    expect(announce).toHaveBeenCalledWith('Live no Instagram, 1 de 2')
    await press('Salvar ordem')
    await waitFor(() => expect(client.isMutating()).toBe(0))
    const { timeline } = await mockBackend.schedule(BRUNO, MANAUS)
    const ids = timeline.flatMap((day) => day.items.map((item) => item.id))
    expect(ids.indexOf(live)).toBe(ids.indexOf(SHOW) - 1)
  })

  it.each([
    ['a Viewer', VIEWER, MANAUS, 'Você não pode editar os itens deste Event.'],
    [
      'a Cancelled Event',
      OWNER,
      FESTIVAL,
      'O Event está cancelado. Descancele para editar os itens.',
    ],
  ])('is closed for %s', async (_, user, event, why) => {
    await renderAs(user, <ItemOrderScreen eventId={event} />)

    expect(await screen.findByText(why)).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Salvar ordem' })).toBeNull()
  })

  it('opens from an item’s actions on the Timeline', async () => {
    await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)

    await fireEvent.press(await screen.findByRole('button', { name: /^19:00, Show/ }))
    await press('Mudar a ordem')

    expect(mockRouter.push).toHaveBeenCalledWith(`/events/${MANAUS}/order`)
  })
})
