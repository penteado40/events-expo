import { foldText } from '@/shared/domain/fold-text'

/** The large icon drawn faintly over an Event's or item's cover, and on the "Seu carro" card. */
export type Illustration = 'car' | 'flight' | 'calendar'

/** Words that tell what a name is about, folded (no accents, lowercase). */
const WORDS: [Illustration, string[]][] = [
  ['flight', ['voo', 'voos', 'aereo', 'aeroporto', 'viagem']],
  ['car', ['carro', 'carros', 'translado', 'transfer', 'van', 'onibus', 'carona']],
]

/**
 * The illustration of an Event or an item (PROJ-273): neither has a type, so it is read from the
 * words of its names, the first name that tells winning (an item's own name before its Fields of
 * people). A ride draws a car, a flight a plane; anything else, the calendar.
 */
export function illustrationOf(...names: (string | null | undefined)[]): Illustration {
  for (const name of names) {
    if (!name) continue
    const words = foldText(name).split(/[^a-z0-9]+/)
    const found = WORDS.find(([, list]) => list.some((word) => words.includes(word)))
    if (found) return found[0]
  }
  return 'calendar'
}
