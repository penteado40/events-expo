import { mapSearchUrl } from '../map-link'

describe('mapSearchUrl', () => {
  const address = 'Av. Getúlio Vargas, 741 - Centro'
  const query = 'Av.%20Get%C3%BAlio%20Vargas%2C%20741%20-%20Centro'

  it('searches the text in Apple Maps on iOS', () => {
    expect(mapSearchUrl(address, 'ios')).toBe(`https://maps.apple.com/?q=${query}`)
  })

  it('searches the text through a geo: link on Android', () => {
    expect(mapSearchUrl(address, 'android')).toBe(`geo:0,0?q=${query}`)
  })

  it('searches the text in Google Maps on the web, trimmed', () => {
    expect(mapSearchUrl(`  ${address} `, 'web')).toBe(
      `https://www.google.com/maps/search/?api=1&query=${query}`,
    )
  })
})
