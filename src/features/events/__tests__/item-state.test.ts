import type { GroupRole } from '@/shared/domain/group-role'

import {
  audienceChangedText,
  audienceMark,
  emptiedAudienceText,
  itemActions,
  lastChangeText,
  type ItemActions,
} from '../item-state'
import type { Event, EventItem } from '../schemas'

describe('itemActions', () => {
  const none: ItemActions = {
    edit: false,
    publish: false,
    cancel: false,
    uncancel: false,
    delete: false,
  }
  const published = { state: 'PUBLISHED', cancelled: false } as const
  const inDraft = { state: 'DRAFT', cancelled: false } as const
  const cancelled = { state: 'PUBLISHED', cancelled: true } as const

  type Row = [GroupRole, Pick<Event, 'state' | 'cancelled'>, EventItem['state'], ItemActions]
  it.each<Row>([
    // An Owner, by the item's state: in Draft, edited, published or deleted; published, edited or
    // cancelled; Cancelled, frozen, only uncancelled.
    ['OWNER', published, 'DRAFT', { ...none, edit: true, publish: true, delete: true }],
    ['OWNER', published, 'PUBLISHED', { ...none, edit: true, cancel: true }],
    ['OWNER', published, 'CANCELLED', { ...none, uncancel: true }],
    // In an Event in Draft, nobody sees its items yet: a published one is deleted too.
    ['OWNER', inDraft, 'PUBLISHED', { ...none, edit: true, cancel: true, delete: true }],
    ['OWNER', inDraft, 'CANCELLED', { ...none, uncancel: true }],
    // A Cancelled Event is frozen, items and all, until it is un-cancelled.
    ['OWNER', cancelled, 'DRAFT', none],
    ['OWNER', cancelled, 'PUBLISHED', none],
    ['OWNER', cancelled, 'CANCELLED', none],
    // The Super admin writes like an Owner.
    ['SUPER_ADMIN', published, 'DRAFT', { ...none, edit: true, publish: true, delete: true }],
    ['SUPER_ADMIN', published, 'PUBLISHED', { ...none, edit: true, cancel: true }],
    ['SUPER_ADMIN', published, 'CANCELLED', { ...none, uncancel: true }],
    ['SUPER_ADMIN', inDraft, 'PUBLISHED', { ...none, edit: true, cancel: true, delete: true }],
    ['SUPER_ADMIN', cancelled, 'PUBLISHED', none],
    // A Viewer only reads, a Participant or not: being one changes nothing here.
    // A Finished event (published, its period over) keeps its actions: still edited.
    ['VIEWER', published, 'DRAFT', none],
    ['VIEWER', published, 'PUBLISHED', none],
    ['VIEWER', published, 'CANCELLED', none],
    ['VIEWER', inDraft, 'PUBLISHED', none],
    ['VIEWER', cancelled, 'PUBLISHED', none],
  ])('%s, in an Event %o, has for an item %s: %o', (role, event, item, actions) => {
    expect(itemActions(role, event, item)).toEqual(actions)
  })
})

describe('lastChangeText', () => {
  const now = new Date('2026-11-21T22:00:00.000Z')
  const twoHoursAgo = '2026-11-21T20:00:00.000Z'

  it('says who changed the item last and when: "Alterado por Bruno Reis há 2 h"', () => {
    const item = { updatedAt: twoHoursAgo, updatedBy: { id: 2, name: 'Bruno Reis' } }
    expect(lastChangeText(item, now)).toBe('Alterado por Bruno Reis há 2 h')
  })

  it('says only when for a write by no User (a platform script)', () => {
    expect(lastChangeText({ updatedAt: twoHoursAgo, updatedBy: null }, now)).toBe('Alterado há 2 h')
  })

  it('reads "agora" right after the change', () => {
    const item = { updatedAt: now.toISOString(), updatedBy: { id: 2, name: 'Bruno Reis' } }
    expect(lastChangeText(item, now)).toBe('Alterado por Bruno Reis agora')
  })

  it('says nothing while the API does not send when', () => {
    expect(lastChangeText({ updatedAt: null, updatedBy: null }, now)).toBeNull()
  })
})

describe('audienceMark', () => {
  it('marks nothing on an item for "Todos que vão"', () => {
    expect(audienceMark({ audience: { kind: 'ALL' }, fields: [] })).toBeNull()
  })

  it('marks nothing where the Audience is not told', () => {
    expect(audienceMark({ fields: [] })).toBeNull()
  })

  it.each([
    [[5], { badge: 'SÓ 1 PESSOA', tone: 'gray', spoken: 'só 1 pessoa vê' }],
    [[3, 5, 7], { badge: 'SÓ 3 PESSOAS', tone: 'gray', spoken: 'só 3 pessoas veem' }],
  ])('marks an item of a chosen list %o with how many it has: %o', (userIds, mark) => {
    expect(audienceMark({ audience: { kind: 'SELECTED', userIds }, fields: [] })).toEqual(mark)
  })

  describe('a chosen list emptied by the last one leaving the Event (PROJ-362)', () => {
    const emptied = { kind: 'SELECTED' as const, userIds: [] }
    const person = (userId: number | null, outOfEvent = false) => ({
      userId,
      name: 'Alguém',
      personalNote: null,
      outOfEvent,
    })
    const carro = (people: ReturnType<typeof person>[]) => ({
      id: 3,
      type: 'PEOPLE' as const,
      name: 'Carro 1',
      highlight: false,
      personalNotesVisibility: 'PRIVATE' as const,
      people,
    })

    it('says only the production sees it, and to choose again', () => {
      // Neither a loose name nor someone out of the Event sees the item.
      const item = { audience: emptied, fields: [carro([person(null), person(9, true)])] }

      expect(audienceMark(item)).toEqual({
        badge: 'SÓ A PRODUÇÃO VÊ',
        tone: 'gold',
        spoken: 'só a produção vê, escolha de novo quem vê',
      })
      expect(emptiedAudienceText(item)).toBe(
        'Quem foi escolhido saiu do Event: só a produção vê o item.',
      )
    })

    it('asks to choose again while someone still sees it from a Field of people', () => {
      const item = { audience: emptied, fields: [carro([person(3), person(4)])] }

      expect(audienceMark(item)).toEqual({
        badge: 'ESCOLHA QUEM VÊ',
        tone: 'gold',
        spoken: 'só 2 pessoas veem, escolha de novo quem vê',
      })
      expect(emptiedAudienceText(item)).toBe(
        'Quem foi escolhido saiu do Event: só a produção e quem está num Field de pessoas veem o item.',
      )
      // In Draft, nobody in the Field sees it yet.
      expect(emptiedAudienceText(item, { published: false })).toBe(
        'Quem foi escolhido saiu do Event: ao publicar, só a produção e quem está num Field de pessoas verão o item.',
      )
    })

    it('asks for no choice on a frozen item', () => {
      expect(audienceMark({ audience: emptied, fields: [] }, { canChoose: false })).toEqual({
        badge: 'SÓ A PRODUÇÃO VÊ',
        tone: 'gray',
        spoken: 'só a produção vê',
      })
      const fields = [carro([person(3), person(4)])]
      expect(audienceMark({ audience: emptied, fields }, { canChoose: false })).toEqual({
        badge: 'SÓ 2 PESSOAS',
        tone: 'gray',
        spoken: 'só 2 pessoas veem',
      })
    })

    it('has no text for "Todos", a list with someone, or an Audience not told', () => {
      expect(emptiedAudienceText({ audience: { kind: 'ALL' }, fields: [] })).toBeNull()
      expect(
        emptiedAudienceText({ audience: { kind: 'SELECTED', userIds: [3] }, fields: [] }),
      ).toBeNull()
      expect(emptiedAudienceText({ fields: [] })).toBeNull()
    })

    it('is told before publishing, when it emptied meanwhile', () => {
      expect(audienceChangedText([])).toBe(
        'Quem vê mudou: agora só a produção vê. Toque em Publicar de novo para confirmar.',
      )
    })
  })

  it('counts, each once, who going is in a Field of people too, never a loose name', () => {
    const carro = {
      id: 3,
      type: 'PEOPLE' as const,
      name: 'Carro 1 - EC',
      highlight: true,
      personalNotesVisibility: 'PRIVATE' as const,
      people: [
        { userId: 3, name: 'Matias Costa', personalNote: null, outOfEvent: false },
        { userId: 4, name: 'Jacque Moreira', personalNote: null, outOfEvent: false },
        { userId: null, name: 'Seu Raimundo', personalNote: null, outOfEvent: false },
        // In the Field, but no longer going.
        { userId: 9, name: 'Tiago Souza', personalNote: null, outOfEvent: true },
      ],
    }
    expect(
      audienceMark({ audience: { kind: 'SELECTED', userIds: [3, 5] }, fields: [carro] }),
    ).toMatchObject({ badge: 'SÓ 3 PESSOAS' })
  })
})
