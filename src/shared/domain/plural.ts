/** A count with its noun: "1 pessoa", "5 pessoas". */
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "A, B e C": names in a sentence. */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`
}
