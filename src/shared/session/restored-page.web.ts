import type { StorageValue } from 'zustand/middleware'

import { useSession } from '@/shared/session'

/** The id of the Session in `localStorage`, which every document of the browser shares. */
function storedSessionId() {
  const { name, storage } = useSession.persist.getOptions()
  // On the web the storage answers at once (secure-storage.web.ts).
  const stored = storage?.getItem(name!) as StorageValue<{
    session?: { id?: string } | null
  }> | null
  return stored?.state.session?.id ?? null
}

const setPageHidden = (hidden: boolean) => {
  document.documentElement.style.opacity = hidden ? '0' : ''
}

/**
 * When the tab loads another document (a typed address, an outside link), the browser may keep the
 * one it left whole in memory and bring it back on "voltar" as it was: signed in, with the account's
 * data, even if that Session has ended since. Such a page reloads, starting over from what is stored
 * now. Until then it still runs, so it stops writing: `stopWriting` cuts what it keeps outside the
 * Session. A signed-in page is hidden when left, so its data isn't seen before this check.
 * Returns the stop.
 */
export function reloadRestoredPage(
  stopWriting: () => void,
  reload: () => void = () => window.location.reload(),
) {
  const onHide = (event: PageTransitionEvent) => {
    if (event.persisted && useSession.getState().session) setPageHidden(true)
  }
  const onShow = (event: PageTransitionEvent) => {
    if (!event.persisted) return
    if (storedSessionId() === (useSession.getState().session?.id ?? null)) {
      setPageHidden(false)
      return
    }
    // Its own Session ending late must not end the one of who signed in after.
    useSession.persist.setOptions({
      storage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    })
    stopWriting()
    reload()
  }
  window.addEventListener('pagehide', onHide)
  window.addEventListener('pageshow', onShow)
  return () => {
    window.removeEventListener('pagehide', onHide)
    window.removeEventListener('pageshow', onShow)
  }
}
