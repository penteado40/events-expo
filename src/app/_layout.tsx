import { ClerkProvider } from '@clerk/expo'
import { tokenCache } from '@clerk/expo/token-cache'
import { QueryClientProvider } from '@tanstack/react-query'
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useState, type ReactNode } from 'react'

import { useSessionCheck } from '@/features/auth'
import { CLERK_PUBLISHABLE_KEY } from '@/shared/lib/clerk-key'
import { deviceCacheStorage } from '@/shared/lib/cache-storage'
import { persistReads, restoreReads } from '@/shared/lib/query-persistence'
import {
  clearCacheOnSignOut,
  createQueryClient,
  refetchOnAppFocus,
} from '@/shared/lib/query-client'
import { endIdentityWithSession, useSession } from '@/shared/session'
import { useAppFonts, useTheme } from '@/shared/theme'

SplashScreen.preventAutoHideAsync()

const queryClient = createQueryClient()
clearCacheOnSignOut(queryClient)
// The last reads come back before they start being kept, so an empty cache never wipes them.
const lastReadsRestored = restoreReads(queryClient, deviceCacheStorage).then(() => {
  persistReads(queryClient, deviceCacheStorage)
})
endIdentityWithSession()
refetchOnAppFocus()

/** Clerk around the app; a development build without its key runs without it (Demo mode only). */
function WithClerk({ children }: { children: ReactNode }) {
  if (CLERK_PUBLISHABLE_KEY === null) return children
  return (
    <ClerkProvider publishableKey={CLERK_PUBLISHABLE_KEY} tokenCache={tokenCache}>
      {children}
    </ClerkProvider>
  )
}

export default function RootLayout() {
  const fontsLoaded = useAppFonts()
  const sessionLoaded = useSession((state) => state.hydrated)
  const signedIn = useSession((state) => state.session !== null)
  const { scheme, colors } = useTheme()
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme
  const navigationTheme = {
    ...base,
    colors: { ...base.colors, background: colors.bg, primary: colors.action, text: colors.text },
  }
  // The screens wait for the saved reads, so none starts a read the saved one should have answered.
  const [readsRestored, setReadsRestored] = useState(false)
  useEffect(() => {
    lastReadsRestored.then(() => setReadsRestored(true))
  }, [])
  const ready = fontsLoaded && sessionLoaded && readsRestored
  // Optimistic startup: a saved Session enters at once; a Live one is re-checked in the background.
  useSessionCheck(sessionLoaded)

  useEffect(() => {
    if (ready) SplashScreen.hideAsync()
  }, [ready])

  if (!ready) return null

  return (
    <WithClerk>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider value={navigationTheme}>
          <StatusBar style="auto" />
          <Stack
            screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
          >
            <Stack.Protected guard={!signedIn}>
              <Stack.Screen name="(auth)/login" />
              <Stack.Screen name="(auth)/forgot-password" />
              <Stack.Screen name="(auth)/activate" />
            </Stack.Protected>
            <Stack.Protected guard={signedIn}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="profile/index" />
              <Stack.Screen name="profile/edit" options={{ presentation: 'fullScreenModal' }} />
              <Stack.Screen
                name="groups/[groupId]/people/add"
                options={{ presentation: 'fullScreenModal' }}
              />
              <Stack.Screen name="groups/[groupId]/people/[userId]" />
              <Stack.Screen name="groups/[groupId]/teams/[teamId]" />
              <Stack.Screen name="events/new" options={{ presentation: 'fullScreenModal' }} />
              <Stack.Screen name="events/[id]/index" />
              <Stack.Screen name="events/[id]/edit" options={{ presentation: 'fullScreenModal' }} />
              <Stack.Screen name="events/[id]/timeline" />
              <Stack.Screen name="events/[id]/participants" />
              <Stack.Screen
                name="events/[id]/items/new"
                options={{ presentation: 'fullScreenModal' }}
              />
              <Stack.Screen
                name="events/[id]/items/[itemId]"
                options={{ presentation: 'fullScreenModal' }}
              />
            </Stack.Protected>
          </Stack>
        </ThemeProvider>
      </QueryClientProvider>
    </WithClerk>
  )
}
