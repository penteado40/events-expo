import type { CacheStorage } from './query-persistence'

const KEY = 'last-reads'

/** Web is only a development preview: the browser's own storage will do. */
export const deviceCacheStorage: CacheStorage = {
  read: async () => window.localStorage.getItem(KEY),
  write: async (text) => window.localStorage.setItem(KEY, text),
  remove: async () => window.localStorage.removeItem(KEY),
}
