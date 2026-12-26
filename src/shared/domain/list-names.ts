/** Names in a sentence: "Banda", "Banda e Cantores", "Banda, Cantores e Técnica". */
export const listNames = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`
