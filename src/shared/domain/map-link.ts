/**
 * The link that opens a text address in the maps app ("Abrir no mapa", events-api ADR-0021): a
 * search by text, no coordinates. iOS opens Apple Maps, Android the app that takes `geo:`, and the
 * web Google Maps.
 */
export function mapSearchUrl(address: string, os: string): string {
  const query = encodeURIComponent(address.trim())
  if (os === 'ios') return `https://maps.apple.com/?q=${query}`
  if (os === 'android') return `geo:0,0?q=${query}`
  return `https://www.google.com/maps/search/?api=1&query=${query}`
}
