import { File, Paths } from 'expo-file-system'

import type { CacheStorage } from './query-persistence'

const file = () => new File(Paths.document, 'last-reads.json')

/** The last reads as a file in the app's own folder (a keychain is too small for a schedule). */
export const deviceCacheStorage: CacheStorage = {
  read: async () => (file().exists ? file().text() : null),
  write: async (text) => {
    const f = file()
    if (!f.exists) f.create()
    f.write(text)
  },
  remove: async () => {
    if (file().exists) file().delete()
  },
}
