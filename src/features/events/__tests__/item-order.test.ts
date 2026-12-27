import type { EventItem, Schedule } from '../schemas'
import { assembleSchedule } from '../schedule-lines'
import { changedOrders, dropIndex, moveId, orderBlocks, withItemOrder } from '../item-order'

const SATURDAY = '2026-11-21'
const TZ = 'America/Manaus'

function item(id: number, name: string, time?: string | null, timezone = TZ): EventItem {
  return {
    id,
    name,
    when: time === undefined ? null : { date: SATURDAY, time, timezone },
    place: null,
    state: 'PUBLISHED',
    highlight: false,
    fields: [],
    audience: { kind: 'ALL' },
    updatedAt: null,
    updatedBy: null,
    marks: [],
  }
}

const schedule: Schedule = {
  marks: [],
  generalInfo: [item(1, 'Contatos'), item(2, 'O que levar'), item(3, 'Voltagem')],
  timeline: [
    { date: '2026-11-20', items: [{ ...item(9, 'Check-in'), when: null }] },
    {
      date: SATURDAY,
      items: [
        item(4, 'Almoço', null),
        item(5, 'Figurino', null),
        item(6, 'Passagem', '16:00'),
        item(7, 'Show', '19:00'),
        // The same local time in another zone ties too, as in the events-api.
        item(8, 'Live', '19:00', 'America/Sao_Paulo'),
      ],
    },
  ],
}
const names = (s: Schedule) => {
  const period = { startDate: '2026-11-20', endDate: '2026-11-22', timezone: TZ }
  const { generalInfo, days } = assembleSchedule(s, period)
  return [generalInfo, ...days.map((day) => day.items)].map((lines) => lines.map((l) => l.name))
}

describe('item order', () => {
  it('offers only the groups where the time does not decide, of two items or more', () => {
    const blocks = orderBlocks(schedule).map(({ heading, groups }) => [
      heading,
      groups.map(({ time, items }) => [time, items.map((i) => i.id)]),
    ])

    expect(blocks).toEqual([
      ['Informações gerais', [[null, [1, 2, 3]]]],
      [
        'Sáb 21 · sem hora e empates',
        [
          ['a definir', [4, 5]],
          ['19:00', [7, 8]],
        ],
      ],
    ])
  })

  it('assembles the schedule in the manual order: General info, untimed and ties', () => {
    const ordered = [
      [3, 1, 2],
      [5, 4],
      [8, 7],
    ].reduce(withItemOrder, schedule)

    expect(names(ordered)[0]).toEqual(['Voltagem', 'Contatos', 'O que levar'])
    expect(names(ordered).at(-1)).toEqual(['Figurino', 'Almoço', 'Passagem', 'Live', 'Show'])
    expect(changedOrders(schedule, ordered)).toEqual([
      [3, 1, 2],
      [5, 4],
      [8, 7],
    ])
  })

  it.each([
    ['items of two groups', [4, 7]],
    ['half a group', [2, 1]],
    ['an item that is gone', [2, 1, 3, 99]],
  ])('changes nothing for %s', (_, ids) => {
    const ordered = withItemOrder(schedule, ids)

    expect(ordered).toEqual(schedule)
    expect(changedOrders(schedule, ordered)).toEqual([])
  })

  it('moves one id, up or down', () => {
    expect(moveId([1, 2, 3], 0, 2)).toEqual([2, 3, 1])
    expect(moveId([1, 2, 3], 2, 1)).toEqual([1, 3, 2])
  })

  it.each([
    [0, 26, 0],
    [0, 28, 1],
    [0, 500, 2],
    [2, -28, 1],
    [2, -500, 0],
  ])('drops the row %i dragged by %i at %i', (from, dy, index) => {
    // 46 px rows, 8 px apart: half a step is 27 px.
    expect(dropIndex([46, 46, 46], 8, from, dy)).toBe(index)
  })
})
