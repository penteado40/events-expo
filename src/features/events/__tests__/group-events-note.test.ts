import type { Event } from '../api'
import { groupEventsNote } from '../group-events-note'

/** Saturday, 31 Oct 2026, noon in Vitória. */
const NOW = new Date('2026-10-31T12:00:00-03:00')

function event(id: number, dates: [string, string], extra: Partial<Event> = {}) {
  return {
    id,
    groupId: 1,
    name: `Event ${id}`,
    place: 'Vitória, ES',
    period: { startDate: dates[0], endDate: dates[1], timezone: 'America/Sao_Paulo' },
    state: 'PUBLISHED',
    cancelled: false,
    isParticipant: true,
    ...extra,
  } satisfies Event
}

const past = event(1, ['2026-10-10', '2026-10-10'])
const today = event(2, ['2026-10-29', '2026-10-31'])
const manaus = event(3, ['2026-11-20', '2026-11-22'])
const cancelled = event(4, ['2026-11-28', '2026-11-28'], { cancelled: true })
const draft = event(5, ['2027-03-12', '2027-03-14'], { state: 'DRAFT' })
const oldDraft = event(6, ['2026-09-01', '2026-09-01'], { state: 'DRAFT' })

describe('groupEventsNote', () => {
  it('counts the published Events still ahead, today\'s too: "3 Events próximos"', () => {
    const events = [past, today, manaus, cancelled, draft, event(7, ['2026-12-01', '2026-12-01'])]

    expect(groupEventsNote(events, 'VIEWER', NOW)).toBe('3 Events próximos')
    expect(groupEventsNote(events, 'OWNER', NOW)).toBe('3 Events próximos')
  })

  it('says one in the singular', () => {
    expect(groupEventsNote([past, manaus], 'VIEWER', NOW)).toBe('1 Event próximo')
  })

  it('with none ahead, tells an Owner of the Drafts still open: "1 Event em rascunho"', () => {
    expect(groupEventsNote([past, draft, oldDraft], 'OWNER', NOW)).toBe('1 Event em rascunho')
    expect(groupEventsNote([draft, { ...draft, id: 8 }], 'SUPER_ADMIN', NOW)).toBe(
      '2 Events em rascunho',
    )
  })

  it('says nothing when there is nothing ahead for the person', () => {
    expect(groupEventsNote([past, cancelled, draft], 'VIEWER', NOW)).toBeNull()
    expect(groupEventsNote([past, oldDraft], 'OWNER', NOW)).toBeNull()
    expect(groupEventsNote([], 'OWNER', NOW)).toBeNull()
  })
})
