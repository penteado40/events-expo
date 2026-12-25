import { ClerkProvider } from '@clerk/expo'
import { resourceCache } from '@clerk/expo/resource-cache'
import { tokenCache } from '@clerk/expo/token-cache'
import type { ReactNode } from 'react'
import { Platform } from 'react-native'

import { CLERK_PUBLISHABLE_KEY } from '@/shared/lib/clerk-key'

/**
 * Clerk's offline cache: without a connection Clerk loads at once from what it last saw, and keeps
 * trying on its own. EXPERIMENTAL in `@clerk/expo`: it may change in any version, so check the
 * opening without a connection (docs/spec.md) when updating the package. Phones only.
 */
const clerkOfflineCache = Platform.OS === 'web' ? undefined : resourceCache

/** Clerk around the app; a development build without its key runs without it (Demo mode only). */
export function WithClerk({ children }: { children: ReactNode }) {
  if (CLERK_PUBLISHABLE_KEY === null) return children
  return (
    <ClerkProvider
      publishableKey={CLERK_PUBLISHABLE_KEY}
      tokenCache={tokenCache}
      __experimental_resourceCache={clerkOfflineCache}
    >
      {children}
    </ClerkProvider>
  )
}
