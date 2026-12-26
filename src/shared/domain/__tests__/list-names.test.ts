import { listNames } from '../list-names'

it.each([
  [['Banda'], 'Banda'],
  [['Banda', 'Cantores'], 'Banda e Cantores'],
  [['Banda', 'Cantores', 'Técnica'], 'Banda, Cantores e Técnica'],
])('lists %j as "%s"', (names, sentence) => {
  expect(listNames(names)).toBe(sentence)
})
