import { savedAtLabel } from '../saved-at'

describe('savedAtLabel', () => {
  const now = new Date(2026, 10, 7, 18, 0)

  it('says the time for a read of today', () => {
    expect(savedAtLabel(new Date(2026, 10, 7, 14, 32).getTime(), now)).toBe('salvo às 14:32')
  })

  it('pads the time', () => {
    expect(savedAtLabel(new Date(2026, 10, 7, 9, 5).getTime(), now)).toBe('salvo às 09:05')
  })

  it('adds the day for an older read', () => {
    expect(savedAtLabel(new Date(2026, 10, 5, 14, 32).getTime(), now)).toBe(
      'salvo em 05/11 às 14:32',
    )
  })
})
