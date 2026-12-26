import { groupLine } from '../group-line'

const group = { id: 1, name: 'Vocal Livre', createdAt: '2026-08-01T12:00:00.000Z' }
const now = new Date('2026-12-26T12:00:00.000Z')

it.each([
  ['Owners and people', { ownerCount: 2, memberCount: 30 }, '2 Owners · 30 pessoas', false],
  ['one of each', { ownerCount: 1, memberCount: 1 }, '1 Owner · 1 pessoa', false],
  ['people but no Owner', { ownerCount: 0, memberCount: 3 }, '3 pessoas', true],
  // An events-api that does not count yet: unknown is not "SEM OWNER".
  ['no counts in the answer', {}, null, false],
])('%s', (_, counts, text, withoutOwner) => {
  expect(groupLine({ ...group, ...counts }, now)).toEqual({ text, withoutOwner })
})

it('says a Group with nobody in it was created today, or when', () => {
  const empty = { ...group, ownerCount: 0, memberCount: 0 }

  expect(groupLine({ ...empty, createdAt: now.toISOString() }, now).text).toBe('criado hoje')
  expect(groupLine(empty, now)).toEqual({ text: 'criado em 01/08/2026', withoutOwner: true })
})
