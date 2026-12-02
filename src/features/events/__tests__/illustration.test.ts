import { illustrationOf } from '../illustration'

describe('illustrationOf', () => {
  it('draws a car for a ride: carro, translado, van, ônibus, carona', () => {
    expect(illustrationOf('Translado de volta')).toBe('car')
    expect(illustrationOf('Show', 'Carro 1 - EC')).toBe('car')
    expect(illustrationOf('Van para o hotel')).toBe('car')
    expect(illustrationOf('ÔNIBUS da banda')).toBe('car')
  })

  it('draws a plane for a flight: voo, aéreo, aeroporto, viagem', () => {
    expect(illustrationOf('Voo VIX → MAO')).toBe('flight')
    expect(illustrationOf('Trecho aéreo')).toBe('flight')
    expect(illustrationOf('Ida ao aeroporto')).toBe('flight')
  })

  it('takes the first name that tells, so the item wins over its Fields', () => {
    expect(illustrationOf('Voo VIX → MAO', 'Carro 1')).toBe('flight')
  })

  it('matches whole words only, and falls back to the calendar', () => {
    expect(illustrationOf('Saída Manaus')).toBe('calendar')
    expect(illustrationOf('Vanessa canta')).toBe('calendar')
    expect(illustrationOf('Envoo')).toBe('calendar')
    expect(illustrationOf()).toBe('calendar')
    expect(illustrationOf(null, undefined)).toBe('calendar')
  })
})
