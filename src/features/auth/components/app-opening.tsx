import { useEffect, useState, type ReactNode } from 'react'
import { Platform } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'

import { ASSEMBLE_MS } from '@/shared/components/ui'

import { useOpeningCheck } from '../hooks/use-opening-check'
import { OpeningScreen } from './opening-screen'

type Props = {
  /** The fonts, the stored Session and the saved reads are loaded: the screens can show. */
  ready: boolean
  /** Whether there are saved reads for the Início to open without a connection; asked once `ready`. */
  hasSavedReads: () => boolean
  /** The app's screens, mounted only once the saved Session is settled. */
  children: ReactNode
}

/**
 * The app's opening, once per cold start: the animated splash over the check of the saved Session,
 * so no screen shows before knowing whether it still holds. Once open it never comes back.
 */
export function AppOpening({ ready, hasSavedReads, children }: Props) {
  const { check, retry } = useOpeningCheck()
  // On a phone the icon assembles once before the app opens; the web never waits for it.
  const skipsAnimation = useReducedMotion() || Platform.OS === 'web'
  const [assembled, setAssembled] = useState(false)
  const [withoutConnection, setWithoutConnection] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setAssembled(true), ASSEMBLE_MS)
    return () => clearTimeout(timer)
  }, [])

  const settled = withoutConnection || (check === 'answered' && (assembled || skipsAnimation))
  if (!open && ready && settled) setOpen(true)

  if (open) return children

  const waiting = !ready || check === 'checking' || check === 'answered'
  return (
    <OpeningScreen
      state={waiting ? 'animated' : check}
      onRetry={retry}
      onOpenOffline={ready && hasSavedReads() ? () => setWithoutConnection(true) : undefined}
    />
  )
}
