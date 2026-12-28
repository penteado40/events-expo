import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native'

import { networkError } from '@/shared/lib/api-error'
import { mockBackend } from '@/shared/mock-backend'

import { itemsRepository, scheduleRepository } from '../api'
import { EventScreen } from '../components/event-screen'
import { EditItemScreen, NewItemScreen } from '../components/item-editor-screen'
import { TimelineScreen } from '../components/timeline-screen'
import { participantsQueryKey } from '../hooks/use-participants'
import { renderAs } from './render-as'

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() }
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }))
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}))

const OWNER = 2
const VIEWER = 5
const BRUNO = { email: 'bruno.reis@example.com' }
/** Saída Manaus: published, 20 to 22 Nov 2026, in Manaus' timezone. */
const MANAUS = 3
/** Turnê Minas: in Draft, 12 to 14 Mar 2027, in São Paulo's timezone. */
const MINAS = 2
/** Festival de Verão: Cancelled. */
const FESTIVAL = 5
/** Saída Manaus' Show, Saturday 19:00 at Teatro Amazonas: published. */
const SHOW = 5
/** Saída Manaus' Passagem de som, Saturday 16:00 at Teatro Amazonas: published. */
const PASSAGEM = 6
/** Saída Manaus' Check-out, Sunday 11:00: published, as Bruno last wrote it. */
const CHECK_OUT = 9

const field = (label: string) => screen.getByLabelText(label)
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }))
const allItems = async (eventId: number) => {
  const { generalInfo, timeline } = await mockBackend.schedule(BRUNO, eventId)
  return [...generalInfo, ...timeline.flatMap((d) => d.items)]
}

/** The items written in Turnê Minas, in Draft: born published. */
const minas = { passagem: 0, show: 0, fields: { obs: 0, contato: 0 } }
beforeAll(async () => {
  const palacio = { name: 'Palácio das Artes' }
  minas.passagem = (
    await mockBackend.createItem(BRUNO, MINAS, {
      name: 'Passagem de som',
      date: '2027-03-13',
      time: '16:00',
      place: palacio,
    })
  ).id
  minas.show = (
    await mockBackend.createItem(BRUNO, MINAS, {
      name: 'Show',
      date: '2027-03-13',
      time: '20:00',
      place: palacio,
    })
  ).id
  const field = (name: string, value: string) =>
    mockBackend.addField(BRUNO, MINAS, minas.show, { type: 'TEXT', name, value })
  minas.fields.obs = (await field('Obs', 'Figurino azul')).id
  minas.fields.contato = (await field('Contato', 'Produção: (27) 99999-0000')).id
  await mockBackend.createItem(BRUNO, MINAS, {
    name: 'Check-out',
    date: '2027-03-14',
    time: '11:00',
  })
})

beforeEach(() => {
  mockRouter.push.mockClear()
  mockRouter.back.mockClear()
})

describe('EventScreen, the schedule in short', () => {
  it('shows the Owner the General info and a line per day, the eve outside the period', async () => {
    await renderAs(OWNER, <EventScreen eventId={MANAUS} />)

    expect(await screen.findByText('O que levar · Contatos')).toBeOnTheScreen()
    const eve = screen.getByRole('button', { name: /^Qui 19, Técnica viaja antes/ })
    expect(within(eve).getByText('FORA DO PERÍODO')).toBeOnTheScreen()
    expect(
      screen.getByRole('button', {
        name: 'Dom 22, Translado de volta, Check-out, Voo MAO → VIX, 3',
      }),
    ).toBeOnTheScreen()
  })

  it('marks in the day line an item in Draft (RASCUNHO) and a Cancelled one (CANCELADO, struck)', async () => {
    const { id } = await mockBackend.createItem(BRUNO, MANAUS, {
      name: 'Ensaio no hotel',
      date: '2026-11-21',
      time: '11:00',
    })
    await mockBackend.cancelItem(BRUNO, MANAUS, SHOW)
    try {
      await renderAs(OWNER, <EventScreen eventId={MANAUS} />)

      const saturday = await screen.findByRole('button', {
        name: 'Sáb 21, Almoço, Ensaio no hotel (rascunho), Passagem de som, Show (cancelado), 4',
      })
      expect(within(saturday).getByText('RASCUNHO')).toBeOnTheScreen()
      expect(within(saturday).getByText('CANCELADO')).toBeOnTheScreen()
      expect(within(saturday).getByText('Show')).toHaveStyle({
        textDecorationLine: 'line-through',
      })
      expect(within(saturday).getByText('Ensaio no hotel')).not.toHaveStyle({
        textDecorationLine: 'line-through',
      })
    } finally {
      await mockBackend.uncancelItem(BRUNO, MANAUS, SHOW)
      await mockBackend.deleteItem(BRUNO, MANAUS, id)
    }
  })

  it('opens the Timeline and the new item from it, in an Event in Draft', async () => {
    await renderAs(OWNER, <EventScreen eventId={MINAS} />)

    await press(await screen.findByText('Abrir a Timeline').then(() => 'Abrir a Timeline'))
    expect(mockRouter.push).toHaveBeenCalledWith(`/events/${MINAS}/timeline`)
    await press('+ Item')
    expect(mockRouter.push).toHaveBeenCalledWith(`/events/${MINAS}/items/new`)
  })

  it('has "+ Item" in a published Event too', async () => {
    await renderAs(OWNER, <EventScreen eventId={MANAUS} />)

    expect(await screen.findByText('O que levar · Contatos')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: '+ Item' })).toBeOnTheScreen()
  })

  it('has no "+ Item" in a Cancelled Event, frozen', async () => {
    await renderAs(OWNER, <EventScreen eventId={FESTIVAL} />)
    expect(await screen.findByText('Programação')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: '+ Item' })).toBeNull()
  })

  it('shows a Viewer no schedule', async () => {
    await renderAs(VIEWER, <EventScreen eventId={MANAUS} />)

    expect(await screen.findByText('Saída Manaus')).toBeOnTheScreen()
    expect(screen.queryByText('Programação')).toBeNull()
  })
})

describe('TimelineScreen', () => {
  it('puts the 00:40 transfer on Sunday and the eve on the eve, marked outside the period', async () => {
    await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)

    const headings = (await screen.findAllByRole('header')).map((h) => h.props.children)
    expect(headings.flat().filter((t: unknown) => typeof t === 'string')).toEqual(
      expect.arrayContaining(['Qui 19', 'Sex 20', 'Sáb 21', 'Dom 22']),
    )
    expect(screen.getByLabelText('00:40, Translado de volta')).toBeOnTheScreen()
    expect(screen.getByText('FORA DO PERÍODO')).toBeOnTheScreen()
    expect(screen.getByLabelText('a definir, Técnica viaja antes')).toBeOnTheScreen()
  })

  it('shows the untimed ("a definir") before the timed in a day', async () => {
    await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)

    const rows = (await screen.findAllByLabelText(/Almoço|Passagem de som|Show/)).map(
      (row) => row.props.accessibilityLabel,
    )
    expect(rows).toEqual([
      'a definir, Almoço',
      '16:00, Passagem de som, Teatro Amazonas · Contato: Técnico do teatro: (92) 98888-0000',
      '19:00, Show, Teatro Amazonas · Figurino: azul · Chegada: 18:00',
    ])
  })

  it('labels a time in a timezone other than the Event’s by the zone’s city: "horário de São Paulo"', async () => {
    await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)

    expect(await screen.findAllByText('Vitória · horário de São Paulo')).toHaveLength(2)
    expect(screen.getByLabelText(/^14:30, Check-in/).props.accessibilityLabel).not.toMatch(
      /horário/,
    )
  })

  it('shows an item with Fields in Highlight as the featured card, with them under the name, until cancelled', async () => {
    await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)

    expect(
      await screen.findByText('Teatro Amazonas · Figurino: azul · Chegada: 18:00'),
    ).toBeOnTheScreen()
    // No Field in Highlight: a plain row.
    expect(screen.getByText('Check-out')).not.toHaveStyle({ fontSize: 20 })
    expect(screen.getByText('Show')).toHaveStyle({ fontSize: 20 })
  })

  it('signs discreetly, for the production only, the item that is in the Resumo by itself', async () => {
    await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)

    const row = await screen.findByLabelText(/^05:30, Saída da sede/)
    expect(within(row).getByText('NO RESUMO')).toBeOnTheScreen()
    expect(row.props.accessibilityLabel).toMatch(/no Resumo$/)
    // An item with a Field in Highlight and none of its own carries no sign.
    expect(within(screen.getByLabelText(/^19:00, Show/)).queryByText('NO RESUMO')).toBeNull()
  })

  it('shows the item in the Resumo by itself as a featured card to a Participant, with no sign', async () => {
    await renderAs(VIEWER, <TimelineScreen eventId={MANAUS} />)

    const row = await screen.findByLabelText(/^05:30, Saída da sede/)
    expect(screen.queryByText('NO RESUMO')).toBeNull()
    expect(row.props.accessibilityLabel).not.toMatch(/no Resumo/)
  })

  it('cancels a published item of a published Event: CANCELADO and its name struck, until uncancelled', async () => {
    await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)

    await press(
      await screen
        .findByText('Show')
        .then(() => '19:00, Show, Teatro Amazonas · Figurino: azul · Chegada: 18:00'),
    )
    expect(screen.queryByRole('button', { name: 'Apagar' })).toBeNull()
    await press('Cancelar item')

    const cancelled = await screen.findByRole('button', {
      name: '19:00, Show, Teatro Amazonas, cancelado',
    })
    expect(within(cancelled).getByText('CANCELADO')).toBeOnTheScreen()
    expect(within(cancelled).getByText('Show')).toHaveStyle({ textDecorationLine: 'line-through' })
    expect((await allItems(MANAUS)).find((i) => i.id === SHOW)?.state).toBe('CANCELLED')

    await fireEvent.press(cancelled)
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Apagar' })).toBeNull()
    await press('Descancelar')

    expect(
      await screen.findByRole('button', {
        name: '19:00, Show, Teatro Amazonas · Figurino: azul · Chegada: 18:00',
      }),
    ).toBeOnTheScreen()
    expect(screen.queryByText('CANCELADO')).toBeNull()
    expect((await allItems(MANAUS)).find((i) => i.id === SHOW)?.state).toBe('PUBLISHED')
  })

  it('publishes an item in Draft of a published Event from its actions, taking off RASCUNHO', async () => {
    const { id } = await mockBackend.createItem(BRUNO, MANAUS, {
      name: 'Ensaio no hotel',
      date: '2026-11-21',
      time: '11:00',
    })
    await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)

    const draft = await screen.findByRole('button', {
      name: /^11:00, Ensaio no hotel, (novo, )?rascunho$/,
    })
    expect(within(draft).getByText('RASCUNHO')).toBeOnTheScreen()
    await fireEvent.press(draft)
    expect(screen.queryByRole('button', { name: 'Cancelar item' })).toBeNull()
    await press('Publicar')

    // Since the Last seen: the old badge stays, struck, until the next visit.
    const published = await screen.findByRole('button', {
      name: '11:00, Ensaio no hotel, antes rascunho',
    })
    expect(within(published).getByText('RASCUNHO')).toHaveStyle({
      textDecorationLine: 'line-through',
    })
    await mockBackend.deleteItem(BRUNO, MANAUS, id)
  })

  it('publishes from the actions only after saying who sees the item now, if another Owner changed it', async () => {
    const { id } = await mockBackend.createItem(BRUNO, MANAUS, { name: 'Coletiva' })
    await mockBackend.updateItem(BRUNO, MANAUS, id, {
      audience: { kind: 'SELECTED', userIds: [3] },
    })
    try {
      const { client } = await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)
      await fireEvent.press(await screen.findByRole('button', { name: /Coletiva.*só 1 pessoa vê/ }))
      const state = async () => (await allItems(MANAUS)).find((i) => i.id === id)?.state

      // Named only once who goes is read, after the actions open.
      await waitFor(() =>
        expect(client.getQueryState(participantsQueryKey(MANAUS))?.status).toBe('success'),
      )
      // Someone put in a Field of people sees it too, with the same list.
      await mockBackend.addField(BRUNO, MANAUS, id, {
        type: 'PEOPLE',
        name: 'Carro',
        people: [{ userId: 5 }],
      })
      await press('Publicar')
      expect(await screen.findByText(/agora só Matias Costa e Lu Andrade veem/)).toBeOnTheScreen()
      expect(await state()).toBe('DRAFT')

      await mockBackend.updateItem(BRUNO, MANAUS, id, { audience: { kind: 'ALL' } })
      await press('Publicar')
      expect(
        await screen.findByText(
          'Quem vê mudou: agora todos que vão veem. Toque em Publicar de novo para confirmar.',
        ),
      ).toBeOnTheScreen()
      expect(await state()).toBe('DRAFT')

      // With no answer, nothing is published.
      const read = jest.spyOn(mockBackend, 'schedule').mockRejectedValueOnce(networkError())
      await press('Publicar')
      expect(await screen.findByText(networkError().message)).toBeOnTheScreen()
      read.mockRestore()
      expect(await state()).toBe('DRAFT')

      await press('Publicar')
      await waitFor(async () => expect(await state()).toBe('PUBLISHED'))
    } finally {
      await mockBackend.deleteItem(BRUNO, MANAUS, id)
    }
  })

  it('deletes an item in Draft of a published Event after the confirmation', async () => {
    await mockBackend.createItem(BRUNO, MANAUS, { name: 'Ensaio extra', date: '2026-11-21' })
    await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)

    await press(await screen.findByText('Ensaio extra').then(() => /^a definir, Ensaio extra/))
    await press('Apagar')
    await press('Apagar')

    // Its ghost stays until the next visit, with no actions.
    await screen.findByLabelText('a definir, Ensaio extra, item apagado')
    expect(screen.queryByRole('button', { name: /Ensaio extra/ })).toBeNull()
    expect((await allItems(MANAUS)).map((i) => i.name)).not.toContain('Ensaio extra')
  })

  it('deletes an item after the confirmation', async () => {
    await renderAs(OWNER, <TimelineScreen eventId={MINAS} />)

    await press(await screen.findByText('Check-out').then(() => '11:00, Check-out'))
    await press('Apagar')
    expect(screen.getByText('O item sai da programação e não dá para desfazer.')).toBeOnTheScreen()
    await press('Apagar')

    await screen.findByLabelText('11:00, Check-out, item apagado')
    expect(screen.queryByRole('button', { name: /Check-out/ })).toBeNull()
    expect((await allItems(MINAS)).map((i) => i.name)).not.toContain('Check-out')
  })

  it('shows the Owner an item of a chosen list among the others, marked with how many it has', async () => {
    await mockBackend.updateItem(BRUNO, MANAUS, PASSAGEM, {
      audience: { kind: 'SELECTED', userIds: [3, 4] },
    })
    await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)

    const chosen = await screen.findByRole('button', {
      name: '16:00, Passagem de som, Teatro Amazonas · Contato: Técnico do teatro: (92) 98888-0000, só 2 pessoas veem',
    })
    expect(within(chosen).getByText('SÓ 2 PESSOAS')).toBeOnTheScreen()
    // "Todos que vão" is not marked.
    expect(screen.getAllByText(/^SÓ /)).toHaveLength(1)
    await mockBackend.updateItem(BRUNO, MANAUS, PASSAGEM, { audience: { kind: 'ALL' } })
  })

  it('tells the Owner that only the production sees an item whose last chosen left the Event', async () => {
    const { id } = await mockBackend.createItem(BRUNO, MANAUS, { name: 'Coletiva' })
    await mockBackend.updateItem(BRUNO, MANAUS, id, {
      audience: { kind: 'SELECTED', userIds: [5] },
    })
    await mockBackend.removeParticipant(BRUNO, MANAUS, 5)
    try {
      const { unmount } = await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)
      const row = await screen.findByRole('button', {
        name: /Coletiva.*só a produção vê, escolha de novo quem vê/,
      })
      expect(within(row).getByText('SÓ A PRODUÇÃO VÊ')).toBeOnTheScreen()
      await fireEvent.press(row)
      expect(
        screen.getByText(
          'Quem foi escolhido saiu do Event: ao publicar, só a produção verá o item. Toque em Editar e escolha de novo quem vê.',
        ),
      ).toBeOnTheScreen()
      await unmount()

      await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={id} />)
      const warning =
        'Quem foi escolhido saiu do Event: ao publicar, só a produção verá o item. Escolha alguém ou Todos.'
      expect(await screen.findByText(warning)).toBeOnTheScreen()
      await fireEvent.press(screen.getByRole('switch', { name: /^Todos que vão/ }))
      expect(screen.queryByText(warning)).toBeNull()
      await press('Salvar')
      await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
      expect((await allItems(MANAUS)).find((i) => i.id === id)?.audience).toEqual({ kind: 'ALL' })
    } finally {
      await mockBackend.addParticipant(BRUNO, MANAUS, 5)
      await mockBackend.deleteItem(BRUNO, MANAUS, id)
    }
  })

  it('asks for no choice of who sees an item in a Cancelled Event, frozen', async () => {
    const { id } = await mockBackend.createItem(BRUNO, MANAUS, { name: 'Coletiva' })
    await mockBackend.updateItem(BRUNO, MANAUS, id, {
      audience: { kind: 'SELECTED', userIds: [5] },
    })
    await mockBackend.removeParticipant(BRUNO, MANAUS, 5)
    await mockBackend.cancelEvent(BRUNO, MANAUS)
    try {
      await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)
      expect(await screen.findByText('SÓ A PRODUÇÃO VÊ')).toBeOnTheScreen()
      expect(screen.queryByLabelText(/escolha de novo quem vê/)).toBeNull()
    } finally {
      await mockBackend.uncancelEvent(BRUNO, MANAUS)
      await mockBackend.addParticipant(BRUNO, MANAUS, 5)
      await mockBackend.deleteItem(BRUNO, MANAUS, id)
    }
  })

  it('shows in the item’s actions who changed it last and when: "Alterado por Bruno Reis há 2 h"', async () => {
    // Two hours after the Manaus scenario's items were last written, by Bruno.
    jest.useFakeTimers({ now: new Date('2026-10-20T14:00:00.000Z'), advanceTimers: true })
    try {
      await renderAs(OWNER, <TimelineScreen eventId={MANAUS} />)

      await press(await screen.findByText('Check-out').then(() => '11:00, Check-out'))

      expect(screen.getByText('Alterado por Bruno Reis há 2 h')).toBeOnTheScreen()
    } finally {
      jest.useRealTimers()
    }
  })

  it('shows the item’s content in its actions, before choosing one', async () => {
    await renderAs(OWNER, <TimelineScreen eventId={MINAS} />)

    await press(await screen.findByText('Show').then(() => '20:00, Show, Palácio das Artes'))

    expect(screen.getByText('Contato')).toBeOnTheScreen()
    expect(screen.getByText('Produção: (27) 99999-0000')).toBeOnTheScreen()
  })

  it('says an item with no Fields has no content yet', async () => {
    await renderAs(OWNER, <TimelineScreen eventId={MINAS} />)

    await press(
      await screen
        .findByText('Passagem de som')
        .then(() => '16:00, Passagem de som, Palácio das Artes'),
    )

    expect(screen.getByText('Sem conteúdo ainda.')).toBeOnTheScreen()
  })

  it('opens the editor of an item from its actions', async () => {
    await renderAs(OWNER, <TimelineScreen eventId={MINAS} />)

    await press(await screen.findByText('Show').then(() => '20:00, Show, Palácio das Artes'))
    await press('Editar')

    expect(mockRouter.push).toHaveBeenCalledWith(`/events/${MINAS}/items/${minas.show}/edit`)
  })
})

describe('NewItemScreen', () => {
  it('refuses a time with no day, sending nothing', async () => {
    const createItem = jest.spyOn(mockBackend, 'createItem')
    await renderAs(OWNER, <NewItemScreen eventId={MINAS} />)

    await fireEvent.changeText(await screen.findByLabelText('Nome do item'), 'Ensaio no hotel')
    await fireEvent.changeText(field('Hora · São Paulo'), '1100')
    expect(field('Hora · São Paulo').props.value).toBe('11:00')
    await press('Criar item')

    expect(screen.getByText('Para pôr a hora, informe o dia.')).toBeOnTheScreen()
    expect(createItem).not.toHaveBeenCalled()
    expect(mockRouter.back).not.toHaveBeenCalled()
    createItem.mockRestore()
  })

  it('refuses a name of 247 characters (the limit is 200), sending nothing', async () => {
    const createItem = jest.spyOn(mockBackend, 'createItem')
    await renderAs(OWNER, <NewItemScreen eventId={MINAS} />)

    await fireEvent.changeText(await screen.findByLabelText('Nome do item'), 'x'.repeat(247))
    await fireEvent.changeText(field('Dia'), '13032027')
    await press('Criar item')

    expect(await screen.findByText('Use um nome de até 200 caracteres.')).toBeOnTheScreen()
    expect(createItem).not.toHaveBeenCalled()
    expect(mockRouter.back).not.toHaveBeenCalled()
    createItem.mockRestore()
  })

  it('refuses a place name over 200 characters and an address Field over 500, sending nothing', async () => {
    const createItem = jest.spyOn(mockBackend, 'createItem')
    await renderAs(OWNER, <NewItemScreen eventId={MINAS} />)

    await fireEvent.changeText(await screen.findByLabelText('Nome do item'), 'Ensaio')
    await fireEvent.changeText(field('Nome do lugar'), 'x'.repeat(201))
    await press('+ Field de endereço')
    await fireEvent.changeText(field('Endereço'), 'x'.repeat(501))
    await press('Criar item')

    expect(await screen.findByText('Use até 200 caracteres.')).toBeOnTheScreen()
    expect(screen.getByText('Use um endereço de até 500 caracteres.')).toBeOnTheScreen()
    expect(createItem).not.toHaveBeenCalled()
    createItem.mockRestore()
  })

  it('creates the item with day, local time and a place in its own timezone', async () => {
    await renderAs(OWNER, <NewItemScreen eventId={MINAS} />)

    await fireEvent.changeText(await screen.findByLabelText('Nome do item'), 'Voo para Manaus')
    await fireEvent.changeText(field('Dia'), '11032027')
    await fireEvent.changeText(field('Nome do lugar'), 'Manaus')
    await press('Trocar o fuso do lugar')
    await press('Manaus (GMT−4)')
    expect(field('Hora · Manaus')).toBeOnTheScreen()
    await fireEvent.changeText(field('Hora · Manaus'), '0900')
    await press('Criar item')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    expect((await allItems(MINAS)).find((i) => i.name === 'Voo para Manaus')).toMatchObject({
      when: { date: '2027-03-11', time: '09:00', timezone: 'America/Manaus' },
      place: { name: 'Manaus', timezone: 'America/Manaus' },
    })
  })

  it('creates the item with its text Fields in the editor’s order, one in the Resumo', async () => {
    await renderAs(OWNER, <NewItemScreen eventId={MINAS} />)

    await fireEvent.changeText(await screen.findByLabelText('Nome do item'), 'Ensaio geral')
    await press('+ Field de texto')
    await press('+ Field de texto')
    const names = screen.getAllByLabelText('Nome do Field')
    const values = screen.getAllByLabelText('Valor')
    await fireEvent.changeText(names[0], 'Voltagem')
    await fireEvent.changeText(values[0], '127 V')
    await fireEvent.changeText(names[1], 'O que levar')
    await fireEvent.changeText(values[1], 'In-ear e garrafa')
    await fireEvent.press(screen.getByRole('switch', { name: 'O que levar no Resumo' }))
    expect(screen.getByRole('switch', { name: 'O que levar no Resumo' })).toBeChecked()
    await press('Subir O que levar')
    await press('Criar item')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    const created = (await allItems(MINAS)).find((i) => i.name === 'Ensaio geral')
    expect(created?.fields).toEqual([
      expect.objectContaining({ name: 'O que levar', value: 'In-ear e garrafa', highlight: true }),
      expect.objectContaining({ name: 'Voltagem', value: '127 V', highlight: false }),
    ])
  })

  it('saving again after a Field failed to save, keeps the one item already created', async () => {
    const addField = jest.spyOn(mockBackend, 'addField').mockRejectedValueOnce(new Error('offline'))
    await renderAs(OWNER, <NewItemScreen eventId={MINAS} />)

    await fireEvent.changeText(await screen.findByLabelText('Nome do item'), 'Jantar')
    await press('+ Field de texto')
    await fireEvent.changeText(field('Nome do Field'), 'Obs')
    await fireEvent.changeText(field('Valor'), 'Mesa para 20')
    await press('Criar item')
    expect(await screen.findByText('Não foi possível salvar. Tente de novo.')).toBeOnTheScreen()
    await press('Criar item')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    const dinners = (await allItems(MINAS)).filter((i) => i.name === 'Jantar')
    expect(dinners).toHaveLength(1)
    expect(dinners[0].fields).toEqual([
      expect.objectContaining({ name: 'Obs', value: 'Mesa para 20' }),
    ])
    addField.mockRestore()
  })

  describe('saving again after a new Field was added and another failed', () => {
    const names = async (name: string) =>
      (await allItems(MINAS)).find((i) => i.name === name)?.fields.map((f) => f.name)
    /** "Um" is added and "Dois" fails. */
    const failHalfway = async (name: string) => {
      await renderAs(OWNER, <NewItemScreen eventId={MINAS} />)
      await fireEvent.changeText(await screen.findByLabelText('Nome do item'), name)
      for (const fieldName of ['Um', 'Dois']) {
        await press('+ Field de texto')
        await fireEvent.changeText(screen.getAllByLabelText('Nome do Field').at(-1)!, fieldName)
      }
      const add = itemsRepository.addField
      jest
        .spyOn(itemsRepository, 'addField')
        .mockImplementationOnce(add)
        .mockRejectedValueOnce(networkError())
      await press('Criar item')
      expect(await screen.findByText(networkError().message)).toBeOnTheScreen()
      expect(await names(name)).toEqual(['Um'])
    }
    const created = () => waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    afterEach(() => jest.restoreAllMocks())

    it('deletes the one added when it was taken out since', async () => {
      await failHalfway('Café')
      await press('Apagar Um')
      await press('Criar item')

      await created()
      expect(await names('Café')).toEqual(['Dois'])
    })

    it('deletes it once, even if the next try fails too', async () => {
      await failHalfway('Lanche')
      await press('Apagar Um')
      const removing = jest.spyOn(itemsRepository, 'removeField')
      jest.spyOn(itemsRepository, 'addField').mockRejectedValueOnce(networkError())
      await press('Criar item')
      expect(await screen.findByText(networkError().message)).toBeOnTheScreen()
      await press('Criar item')

      await created()
      expect(await names('Lanche')).toEqual(['Dois'])
      expect(removing).toHaveBeenCalledTimes(1)
    })

    it('goes on when it is already gone from the item', async () => {
      await failHalfway('Ceia')
      const { id, fields } = (await allItems(MINAS)).find((i) => i.name === 'Ceia')!
      await mockBackend.deleteField(BRUNO, MINAS, id, fields[0].id)
      await press('Apagar Um')
      await press('Criar item')

      await created()
      expect(await names('Ceia')).toEqual(['Dois'])
    })
  })

  it('adds a new Field already in the Resumo in one write', async () => {
    const addField = jest.spyOn(mockBackend, 'addField')
    const updateField = jest.spyOn(mockBackend, 'updateField')
    await renderAs(OWNER, <NewItemScreen eventId={MINAS} />)

    await fireEvent.changeText(await screen.findByLabelText('Nome do item'), 'Almoço')
    await press('+ Field de texto')
    await fireEvent.changeText(field('Nome do Field'), 'Onde')
    await fireEvent.changeText(field('Valor'), 'Restaurante do hotel')
    await fireEvent.press(screen.getByRole('switch', { name: 'Onde no Resumo' }))
    await press('Criar item')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    expect(addField).toHaveBeenCalledTimes(1)
    expect(addField.mock.calls[0][3]).toMatchObject({ name: 'Onde', highlight: true })
    expect(updateField).not.toHaveBeenCalled()
    const lunch = (await allItems(MINAS)).find((i) => i.name === 'Almoço')
    expect(lunch?.fields).toEqual([
      expect.objectContaining({ name: 'Onde', value: 'Restaurante do hotel', highlight: true }),
    ])
    addField.mockRestore()
    updateField.mockRestore()
  })

  it('refuses a Field with no name on it, sending nothing', async () => {
    const createItem = jest.spyOn(mockBackend, 'createItem')
    await renderAs(OWNER, <NewItemScreen eventId={MINAS} />)

    await fireEvent.changeText(await screen.findByLabelText('Nome do item'), 'Ensaio')
    await press('+ Field de texto')
    await fireEvent.changeText(field('Valor'), 'Sem nome')
    await press('Criar item')

    expect(screen.getByText('Dê um nome ao Field.')).toBeOnTheScreen()
    expect(createItem).not.toHaveBeenCalled()
    createItem.mockRestore()
  })

  it('saves an item of a published Event in Draft, with RASCUNHO', async () => {
    await renderAs(OWNER, <NewItemScreen eventId={MANAUS} />)

    expect(await screen.findByText('RASCUNHO · só Owners veem')).toBeOnTheScreen()
    await fireEvent.changeText(field('Nome do item'), 'Ensaio de voz')
    await press('Salvar')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    const created = (await allItems(MANAUS)).find((i) => i.name === 'Ensaio de voz')
    expect(created?.state).toBe('DRAFT')
    await mockBackend.deleteItem(BRUNO, MANAUS, created!.id)
  })

  it('publishes an item of a published Event at once with Publicar', async () => {
    await renderAs(OWNER, <NewItemScreen eventId={MANAUS} />)

    await fireEvent.changeText(await screen.findByLabelText('Nome do item'), 'Ensaio de dança')
    await press('Publicar')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    const created = (await allItems(MANAUS)).find((i) => i.name === 'Ensaio de dança')
    expect(created?.state).toBe('PUBLISHED')
    await mockBackend.deleteItem(BRUNO, MANAUS, created!.id)
  })

  it('creates an item of an Event in Draft published, with no RASCUNHO nor Publicar', async () => {
    await renderAs(OWNER, <NewItemScreen eventId={MINAS} />)

    expect(await screen.findByRole('button', { name: 'Criar item' })).toBeOnTheScreen()
    expect(screen.queryByText('RASCUNHO · só Owners veem')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Publicar' })).toBeNull()
  })

  it('is not open in a Cancelled Event', async () => {
    await renderAs(OWNER, <NewItemScreen eventId={FESTIVAL} />)

    expect(
      await screen.findByText('O Event está cancelado. Descancele para editar os itens.'),
    ).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Criar item' })).toBeNull()
  })
})

describe('NewItemScreen, the item\'s Highlight, address and "Onde" (ADR-0021)', () => {
  it('marks the item "No Resumo" and creates it in Highlight with no Field', async () => {
    await renderAs(OWNER, <NewItemScreen eventId={MINAS} />)

    await fireEvent.changeText(await screen.findByLabelText('Nome do item'), 'Saída do hotel')
    expect(screen.getByRole('switch', { name: 'Item no Resumo' })).not.toBeChecked()
    expect(screen.queryByText(/Já aparece no Resumo/)).toBeNull()
    await fireEvent.press(screen.getByRole('switch', { name: 'Item no Resumo' }))
    expect(screen.getByRole('switch', { name: 'Item no Resumo' })).toBeChecked()
    await press('Criar item')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    expect((await allItems(MINAS)).find((i) => i.name === 'Saída do hotel')).toMatchObject({
      highlight: true,
      fields: [],
    })
  })

  it('explains that a Field in Highlight already takes the item to the Resumo, by name', async () => {
    await renderAs(OWNER, <NewItemScreen eventId={MINAS} />)

    await screen.findByLabelText('Nome do item')
    await press('+ Field de texto')
    await fireEvent.changeText(field('Nome do Field'), 'Obs')
    expect(screen.queryByText(/Já aparece no Resumo/)).toBeNull()
    await fireEvent.press(screen.getByRole('switch', { name: 'Obs no Resumo' }))

    expect(screen.getByText('Já aparece no Resumo por causa de Obs')).toBeOnTheScreen()
    await press('+ Field de texto')
    await fireEvent.changeText(screen.getAllByLabelText('Nome do Field')[1], 'Contato')
    await fireEvent.press(screen.getByRole('switch', { name: 'Contato no Resumo' }))
    expect(screen.getByText('Já aparece no Resumo por causa de Obs e Contato')).toBeOnTheScreen()
  })

  it('keeps the Highlight of a Field on its header, the bar below with only up, down and delete', async () => {
    await renderAs(OWNER, <NewItemScreen eventId={MINAS} />)

    await screen.findByLabelText('Nome do item')
    await press('+ Field de texto')
    await fireEvent.changeText(field('Nome do Field'), 'Obs')

    expect(screen.getByRole('switch', { name: 'Obs no Resumo' })).toBeOnTheScreen()
    for (const name of ['Subir Obs', 'Descer Obs', 'Apagar Obs']) {
      expect(screen.getByRole('button', { name })).toBeOnTheScreen()
    }
  })

  it('adds a Field of address named "Endereço", with "Abrir no mapa", and writes it as an address', async () => {
    await renderAs(OWNER, <NewItemScreen eventId={MINAS} />)

    await fireEvent.changeText(await screen.findByLabelText('Nome do item'), 'Check-in')
    await press('+ Field de endereço')
    expect(screen.getByDisplayValue('Endereço')).toBeOnTheScreen()
    expect(screen.queryByRole('link', { name: /Abrir no mapa/ })).toBeNull()
    await fireEvent.changeText(field('Endereço'), 'Av. Getúlio Vargas, 741')
    expect(
      screen.getByRole('link', { name: 'Abrir no mapa: Av. Getúlio Vargas, 741' }),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('switch', { name: 'Endereço no Resumo' }))
    await press('Criar item')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    const created = (await allItems(MINAS)).find((i) => i.name === 'Check-in')
    expect(created?.fields).toEqual([
      expect.objectContaining({
        type: 'ADDRESS',
        name: 'Endereço',
        value: 'Av. Getúlio Vargas, 741',
        highlight: true,
      }),
    ])
    expect(created?.place).toBeNull()
  })

  it('hides the timezone of "Onde" behind "trocar" while the place has none of its own', async () => {
    await renderAs(OWNER, <NewItemScreen eventId={MINAS} />)

    expect(await screen.findByText('Fuso do Event · São Paulo')).toBeOnTheScreen()
    expect(screen.getByLabelText('Hora · São Paulo')).toBeOnTheScreen()
    expect(screen.queryByLabelText(/^Fuso do lugar:/)).toBeNull()
    expect(screen.queryByLabelText('Endereço')).toBeNull()
  })

  it("shows the zone open, with the chosen one and the city on the time, once it differs from the Event's", async () => {
    await renderAs(OWNER, <NewItemScreen eventId={MINAS} />)

    await screen.findByLabelText('Nome do item')
    await press('Trocar o fuso do lugar')
    await press('Manaus (GMT−4)')

    expect(screen.getByRole('button', { name: 'Fuso do lugar: Manaus (GMT−4)' })).toBeOnTheScreen()
    expect(screen.getByLabelText('Hora · Manaus')).toBeOnTheScreen()
    expect(screen.queryByText('Fuso do Event · São Paulo')).toBeNull()
  })
})

describe('EditItemScreen', () => {
  it('opens with the item and saves only what changed', async () => {
    await renderAs(OWNER, <EditItemScreen eventId={MINAS} itemId={minas.passagem} />)

    expect(await screen.findByDisplayValue('Passagem de som')).toBeOnTheScreen()
    expect(field('Dia').props.value).toBe('13/03/2027')
    await fireEvent.changeText(field('Hora · São Paulo'), '1700')
    await press('Salvar')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    expect((await allItems(MINAS)).find((i) => i.id === minas.passagem)).toMatchObject({
      when: { date: '2027-03-13', time: '17:00', timezone: 'America/Sao_Paulo' },
      place: { name: 'Palácio das Artes' },
    })
  })

  it("opens with the zone open when the place's differs from the Event's, and the item's Highlight as it is", async () => {
    // Saída da sede: in Vitória's zone (São Paulo) inside Manaus' Event, in the Resumo by itself.
    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={2} />)

    expect(await screen.findByDisplayValue('Saída da sede')).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Fuso do lugar: São Paulo (GMT−3)' }),
    ).toBeOnTheScreen()
    expect(screen.getByLabelText('Hora · São Paulo')).toBeOnTheScreen()
    expect(screen.getByRole('switch', { name: 'Item no Resumo' })).toBeChecked()
  })

  it("turns the item's own Highlight off and saves only that", async () => {
    const updateItem = jest.spyOn(mockBackend, 'updateItem')
    const id = (await mockBackend.createItem(BRUNO, MINAS, { name: 'Coletiva', highlight: true }))
      .id
    await renderAs(OWNER, <EditItemScreen eventId={MINAS} itemId={id} />)

    await fireEvent.press(await screen.findByRole('switch', { name: 'Item no Resumo' }))
    await press('Salvar')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    expect(updateItem.mock.calls.at(-1)?.[3]).toEqual({ highlight: false })
    expect((await allItems(MINAS)).find((i) => i.id === id)?.highlight).toBe(false)
    updateItem.mockRestore()
  })

  it('ends with who changed the item last and when', async () => {
    jest.useFakeTimers({ now: new Date('2026-10-21T13:00:00.000Z'), advanceTimers: true })
    try {
      await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={CHECK_OUT} />)

      expect(await screen.findByText('Alterado por Bruno Reis ontem')).toBeOnTheScreen()
    } finally {
      jest.useRealTimers()
    }
  })

  it('edits, deletes, reorders and highlights the item’s text Fields, saved in that order', async () => {
    await renderAs(OWNER, <EditItemScreen eventId={MINAS} itemId={minas.show} />)

    expect(await screen.findByDisplayValue('Figurino azul')).toBeOnTheScreen()
    expect(screen.getByRole('switch', { name: 'Obs no Resumo' })).not.toBeChecked()
    await fireEvent.changeText(screen.getByDisplayValue('Figurino azul'), 'Figurino preto')
    await fireEvent.press(screen.getByRole('switch', { name: 'Obs no Resumo' }))
    await press('+ Field de texto')
    await fireEvent.changeText(screen.getAllByLabelText('Nome do Field')[2], 'Voltagem')
    await fireEvent.changeText(screen.getAllByLabelText('Valor')[2], '220 V')
    await press('Subir Voltagem')
    await press('Subir Voltagem')
    await press('Apagar Contato')
    expect(screen.queryByDisplayValue('Produção: (27) 99999-0000')).toBeNull()
    await press('Salvar')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    const show = (await allItems(MINAS)).find((i) => i.id === minas.show)
    expect(show?.fields).toEqual([
      expect.objectContaining({ name: 'Voltagem', value: '220 V', highlight: false }),
      { id: minas.fields.obs, type: 'TEXT', name: 'Obs', value: 'Figurino preto', highlight: true },
    ])
  })

  it('edits a published item of a published Event, with no Publicar', async () => {
    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={6} />)

    expect(await screen.findByDisplayValue('Passagem de som')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Publicar' })).toBeNull()
    expect(screen.queryByText('RASCUNHO · só Owners veem')).toBeNull()
  })

  it('saves what changed of an item in Draft, then publishes it', async () => {
    const { id } = await mockBackend.createItem(BRUNO, MANAUS, { name: 'Ensaio no hall' })
    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={id} />)

    expect(await screen.findByText('RASCUNHO · só Owners veem')).toBeOnTheScreen()
    await fireEvent.changeText(field('Nome do item'), 'Ensaio no saguão')
    await press('Publicar')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    expect((await allItems(MANAUS)).find((i) => i.id === id)).toMatchObject({
      name: 'Ensaio no saguão',
      state: 'PUBLISHED',
    })
    await mockBackend.deleteItem(BRUNO, MANAUS, id)
  })

  it('publishes an item in Draft with Publicar even when nothing of it changed', async () => {
    const { id } = await mockBackend.createItem(BRUNO, MANAUS, { name: 'Ensaio no hall' })
    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={id} />)

    expect(await screen.findByText('RASCUNHO · só Owners veem')).toBeOnTheScreen()
    await press('Publicar')

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    expect((await allItems(MANAUS)).find((i) => i.id === id)?.state).toBe('PUBLISHED')
    await mockBackend.deleteItem(BRUNO, MANAUS, id)
  })

  it('publishes only after saying who a Field added meanwhile by another Owner lets see it', async () => {
    const { id } = await mockBackend.createItem(BRUNO, MANAUS, { name: 'Coletiva' })
    await mockBackend.updateItem(BRUNO, MANAUS, id, {
      audience: { kind: 'SELECTED', userIds: [3] },
    })
    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={id} />)
    await screen.findByText('1 de 4 vão')
    await mockBackend.addField(BRUNO, MANAUS, id, {
      type: 'PEOPLE',
      name: 'Carro',
      people: [{ userId: 5 }],
    })
    const item = async () => (await allItems(MANAUS)).find((i) => i.id === id)

    await press('Publicar')
    expect(await screen.findByText(/agora só Matias Costa e Lu Andrade veem/)).toBeOnTheScreen()
    expect((await item())?.state).toBe('DRAFT')

    await press('Publicar')
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    expect(await item()).toMatchObject({ state: 'PUBLISHED', fields: [{ name: 'Carro' }] })
    await mockBackend.deleteItem(BRUNO, MANAUS, id)
  })

  describe('saving again after a save that failed', () => {
    let id = 0
    let obs = 0
    let contato = 0
    const text = (name: string, value = '') =>
      mockBackend.addField(BRUNO, MANAUS, id, { type: 'TEXT', name, value })
    const item = async () => (await allItems(MANAUS)).find((i) => i.id === id)!
    const names = async () => (await item()).fields.map((f) => f.name)
    const saved = () => waitFor(() => expect(mockRouter.back).toHaveBeenCalled())
    const saveFailing = async () => {
      await press('Salvar')
      expect(await screen.findByText(networkError().message)).toBeOnTheScreen()
      expect(mockRouter.back).not.toHaveBeenCalled()
    }

    beforeEach(async () => {
      id = (await mockBackend.createItem(BRUNO, MANAUS, { name: 'Coletiva' })).id
      obs = (await text('Obs', 'Figurino azul')).id
      contato = (await text('Contato', 'Produção')).id
      await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={id} />)
      await screen.findByDisplayValue('Figurino azul')
    })
    afterEach(async () => {
      jest.restoreAllMocks()
      await mockBackend.deleteItem(BRUNO, MANAUS, id)
    })

    it('keeps a Field another Owner added meanwhile', async () => {
      await fireEvent.changeText(field('Nome do item'), 'Coletiva de imprensa')
      await text('Voltagem', '220 V')
      jest.spyOn(itemsRepository, 'update').mockRejectedValueOnce(networkError())
      await saveFailing()

      await press('Salvar')
      await saved()
      expect(await item()).toMatchObject({ name: 'Coletiva de imprensa' })
      expect(await names()).toEqual(['Obs', 'Contato', 'Voltagem'])
    })

    it('deletes only the Field taken out here, before or after the failure', async () => {
      await press('Apagar Obs')
      await text('Voltagem', '220 V')
      jest.spyOn(itemsRepository, 'removeField').mockRejectedValueOnce(networkError())
      await saveFailing()
      await press('Apagar Contato')

      await press('Salvar')
      await saved()
      expect(await names()).toEqual(['Voltagem'])
    })

    it('does not delete again a Field the failed save already deleted', async () => {
      await press('Apagar Obs')
      await fireEvent.changeText(screen.getByDisplayValue('Produção'), 'Bruno')
      jest.spyOn(itemsRepository, 'updateField').mockRejectedValueOnce(networkError())
      const removing = jest.spyOn(itemsRepository, 'removeField')
      await saveFailing()

      await press('Salvar')
      await saved()
      expect(removing).toHaveBeenCalledTimes(1)
      expect((await item()).fields).toMatchObject([{ id: contato, value: 'Bruno' }])
    })

    it('saves after a Field taken out here was deleted by another Owner too', async () => {
      await press('Apagar Obs')
      await fireEvent.changeText(screen.getByDisplayValue('Produção'), 'Bruno')
      await mockBackend.deleteField(BRUNO, MANAUS, id, obs)
      await press('Salvar')
      await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled())
      expect(mockRouter.back).not.toHaveBeenCalled()

      await press('Salvar')
      await saved()
      expect((await item()).fields).toMatchObject([{ id: contato, value: 'Bruno' }])
    })

    it('does not mix a new Field with one already added and then taken out', async () => {
      for (const name of ['Um', 'Dois']) {
        await press('+ Field de texto')
        await fireEvent.changeText(screen.getAllByLabelText('Nome do Field').at(-1)!, name)
      }
      const add = itemsRepository.addField
      jest
        .spyOn(itemsRepository, 'addField')
        .mockImplementationOnce(add)
        .mockRejectedValueOnce(networkError())
      const reading = jest.spyOn(scheduleRepository, 'get').mockRejectedValue(networkError())
      await saveFailing()
      await press('Apagar Dois')
      await press('Apagar Um')
      await press('+ Field de pessoas')
      await fireEvent.changeText(screen.getAllByLabelText('Nome do Field').at(-1)!, 'Carro')
      reading.mockRestore()

      await press('Salvar')
      await saved()
      expect((await item()).fields).toMatchObject([
        { name: 'Obs' },
        { name: 'Contato' },
        { type: 'PEOPLE', name: 'Carro' },
      ])
    })

    it('sends the place whole with the zone another Owner chose', async () => {
      await fireEvent.changeText(field('Nome do lugar'), 'Arena')
      await mockBackend.updateItem(BRUNO, MANAUS, id, {
        place: { name: null, timezone: 'America/Belem' },
      })
      jest.spyOn(itemsRepository, 'update').mockRejectedValueOnce(networkError())
      await saveFailing()

      await press('Salvar')
      await saved()
      expect((await item()).place).toEqual({ name: 'Arena', timezone: 'America/Belem' })
    })

    it('adds a new Field once, and deletes it when taken out after the failure', async () => {
      for (const name of ['Um', 'Dois']) {
        await press('+ Field de texto')
        await fireEvent.changeText(screen.getAllByLabelText('Nome do Field').at(-1)!, name)
      }
      const add = itemsRepository.addField
      // "Dois" is added, but its answer is lost.
      jest
        .spyOn(itemsRepository, 'addField')
        .mockImplementationOnce(add)
        .mockImplementationOnce(async (...args) => {
          await text('Voltagem', '220 V')
          await add(...args)
          throw networkError()
        })
      await saveFailing()
      await press('Apagar Um')

      await press('Salvar')
      await saved()
      expect(await names()).toEqual(['Obs', 'Contato', 'Voltagem', 'Dois'])
    })

    it('orders the Fields with the one added meanwhile, last', async () => {
      await press('Subir Contato')
      await text('Voltagem', '220 V')
      jest.spyOn(itemsRepository, 'orderFields').mockRejectedValueOnce(networkError())
      await saveFailing()

      await press('Salvar')
      await saved()
      expect(await names()).toEqual(['Contato', 'Obs', 'Voltagem'])
    })

    it('adds again a Field changed here that another Owner deleted, in its place', async () => {
      await fireEvent.changeText(screen.getByDisplayValue('Figurino azul'), 'Figurino preto')
      await mockBackend.deleteField(BRUNO, MANAUS, id, obs)
      await press('Salvar')
      await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled())
      expect(mockRouter.back).not.toHaveBeenCalled()

      await press('Salvar')
      await saved()
      expect((await item()).fields).toMatchObject([
        { name: 'Obs', value: 'Figurino preto' },
        { id: contato, name: 'Contato' },
      ])
    })

    it('publishes only after saying who the Field added meanwhile lets see it', async () => {
      // Who goes is read after the item.
      await fireEvent.press(await screen.findByRole('button', { name: '+ pessoa' }))
      await fireEvent.press(screen.getByRole('checkbox', { name: 'Matias Costa' }))
      await press('Aplicar')
      await mockBackend.addField(BRUNO, MANAUS, id, {
        type: 'PEOPLE',
        name: 'Carro',
        people: [{ userId: 5 }],
      })
      jest.spyOn(itemsRepository, 'update').mockRejectedValueOnce(networkError())
      await saveFailing()

      await press('Publicar')
      expect(await screen.findByText(/agora só Matias Costa e Lu Andrade veem/)).toBeOnTheScreen()
      expect((await item()).state).toBe('DRAFT')
      await press('Publicar')
      await saved()
      expect(await item()).toMatchObject({ state: 'PUBLISHED' })
      expect(await names()).toEqual(['Obs', 'Contato', 'Carro'])
    })

    describe('undone here before the item is read again', () => {
      const audience = async () => (await item()).audience
      const everyone = async () =>
        fireEvent.press(await screen.findByRole('switch', { name: /^Todos que vão/ }))
      const chooseMatias = async () => {
        // Who goes is read after the item.
        await fireEvent.press(await screen.findByRole('button', { name: '+ pessoa' }))
        const matias = screen.getByRole('checkbox', { name: 'Matias Costa' })
        if (!matias.props.accessibilityState?.checked) await fireEvent.press(matias)
        await press('Aplicar')
      }
      const openAgain = async () => {
        await screen.unmount()
        const rendered = await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={id} />)
        await screen.findByDisplayValue('Figurino azul')
        return rendered
      }
      const enabled = () =>
        waitFor(() => expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled())
      /** The item's own part is written, the Field's fails, and so does reading the item again. */
      const saveFailingOffline = async () => {
        await fireEvent.changeText(screen.getByDisplayValue('Produção'), 'Bruno')
        jest.spyOn(itemsRepository, 'updateField').mockRejectedValueOnce(networkError())
        const reading = jest.spyOn(scheduleRepository, 'get').mockRejectedValue(networkError())
        await saveFailing()
        await enabled()
        return () => reading.mockRestore()
      }

      it('closes to the chosen list an item the failed save opened to "Todos"', async () => {
        await mockBackend.updateItem(BRUNO, MANAUS, id, {
          audience: { kind: 'SELECTED', userIds: [3] },
        })
        await openAgain()
        await everyone()
        const online = await saveFailingOffline()
        expect(await audience()).toEqual({ kind: 'ALL' })
        await chooseMatias()
        online()

        await press('Salvar')
        await saved()
        expect(await audience()).toEqual({ kind: 'SELECTED', userIds: [3] })
      })

      it('follows "Quem vê" when another Owner opens it to "Todos" and closes it again', async () => {
        const matias = { kind: 'SELECTED' as const, userIds: [3] }
        await mockBackend.updateItem(BRUNO, MANAUS, id, { audience: matias })
        const { client } = await openAgain()
        const online = await saveFailingOffline()
        online()
        // As when the app comes back to the foreground.
        const readAgain = () => act(() => client.refetchQueries())
        const chosen = () => screen.queryByRole('button', { name: 'Tirar Matias Costa de Quem vê' })
        await mockBackend.updateItem(BRUNO, MANAUS, id, { audience: { kind: 'ALL' } })
        await readAgain()
        expect(chosen()).toBeNull()
        await mockBackend.updateItem(BRUNO, MANAUS, id, { audience: matias })
        await readAgain()
        expect(chosen()).toBeOnTheScreen()

        await press('Salvar')
        await saved()
        expect(await audience()).toEqual(matias)
      })

      it('goes back to "Todos" over the list the failed save wrote', async () => {
        await chooseMatias()
        const online = await saveFailingOffline()
        expect(await audience()).toEqual({ kind: 'SELECTED', userIds: [3] })
        await everyone()
        online()

        await press('Salvar')
        await saved()
        expect(await audience()).toEqual({ kind: 'ALL' })
      })

      it('goes back to "Todos" when undone while the save was on its way', async () => {
        await chooseMatias()
        await fireEvent.changeText(screen.getByDisplayValue('Produção'), 'Bruno')
        jest.spyOn(itemsRepository, 'updateField').mockImplementationOnce(async () => {
          await everyone()
          throw networkError()
        })
        await saveFailing()
        await enabled()

        await press('Salvar')
        await saved()
        expect(await audience()).toEqual({ kind: 'ALL' })
      })

      it('takes out of a Field the person the failed save added', async () => {
        await mockBackend.addField(BRUNO, MANAUS, id, {
          type: 'PEOPLE',
          name: 'Carro',
          people: [{ name: 'Raimundo' }],
        })
        await openAgain()
        const people = async () =>
          (await item()).fields.flatMap((f) =>
            f.type === 'PEOPLE' ? f.people.map((p) => p.name) : [],
          )
        await press('Adicionar nome solto a Carro')
        await fireEvent.changeText(field('Nome solto'), 'Ana')
        await press('Adicionar nome solto')
        // Read before saving, then offline; "Ana" is added, but the answer is lost.
        const update = itemsRepository.updateField
        let offline = () => {}
        jest.spyOn(itemsRepository, 'updateField').mockImplementationOnce(async (...args) => {
          await update(...args)
          offline()
          throw networkError()
        })
        const reading = jest.spyOn(scheduleRepository, 'get')
        offline = () => reading.mockRejectedValue(networkError())
        await saveFailing()
        await enabled()
        expect(await people()).toEqual(['Raimundo', 'Ana'])
        await press('Tirar Ana')
        reading.mockRestore()

        await press('Salvar')
        await saved()
        expect(await people()).toEqual(['Raimundo'])
      })
    })

    it('leaves alone what another Owner changed or deleted, not touched here', async () => {
      await fireEvent.changeText(screen.getByDisplayValue('Produção'), 'Bruno')
      await mockBackend.updateItem(BRUNO, MANAUS, id, { name: 'Entrevista' })
      await mockBackend.deleteField(BRUNO, MANAUS, id, obs)
      await mockBackend.updateField(BRUNO, MANAUS, id, contato, { name: 'Telefone' })
      jest.spyOn(itemsRepository, 'updateField').mockRejectedValueOnce(networkError())
      await saveFailing()

      await press('Salvar')
      await saved()
      expect(await item()).toMatchObject({ name: 'Entrevista' })
      expect((await item()).fields).toMatchObject([
        { id: contato, name: 'Telefone', value: 'Bruno' },
      ])
    })
  })

  it('is not open for a Cancelled item', async () => {
    await mockBackend.cancelItem(BRUNO, MANAUS, 9)
    await renderAs(OWNER, <EditItemScreen eventId={MANAUS} itemId={9} />)

    expect(
      await screen.findByText('Este item está cancelado. Descancele para editar.'),
    ).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Salvar' })).toBeNull()
    await mockBackend.uncancelItem(BRUNO, MANAUS, 9)
  })

  it('tells a Viewer they cannot edit the items', async () => {
    await renderAs(VIEWER, <EditItemScreen eventId={MANAUS} itemId={6} />)

    expect(await screen.findByText('Você não pode editar os itens deste Event.')).toBeOnTheScreen()
  })
})
