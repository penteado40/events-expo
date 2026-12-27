import { QueryClientProvider } from '@tanstack/react-query'
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useState } from 'react'

import { AppOpening } from '@/features/auth'
import { upgradeSavedRead } from '@/features/events'
import { hasSavedHome } from '@/features/groups'
import { deviceCacheStorage } from '@/shared/lib/cache-storage'
import { keepLastReads } from '@/shared/lib/query-persistence'
import {
  clearCacheOnSignOut,
  createQueryClient,
  refetchOnAppFocus,
} from '@/shared/lib/query-client'
import { endIdentityWithSession, useSession } from '@/shared/session'
import { reloadRestoredPage } from '@/shared/session/restored-page'
import { WithClerk } from '@/shared/session/with-clerk'
import { useAppFonts, useTheme } from '@/shared/theme'

SplashScreen.preventAutoHideAsync()

const queryClient = createQueryClient()
clearCacheOnSignOut(queryClient)
const lastReads = keepLastReads(queryClient, deviceCacheStorage, {
  upgrade: upgradeSavedRead,
})
const stopEndingIdentity = endIdentityWithSession()
reloadRestoredPage(() => {
  lastReads.stop()
  stopEndingIdentity()
})
refetchOnAppFocus()

export default function RootLayout() {
  const fontsLoaded = useAppFonts()
  const sessionLoaded = useSession((state) => state.hydrated)
  const signedIn = useSession((state) => state.session !== null)
  const isSuperAdmin = useSession((state) => state.session?.user.isSuperAdmin === true)
  const { scheme, colors } = useTheme()
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme
  const navigationTheme = {
    ...base,
    colors: { ...base.colors, background: colors.bg, primary: colors.action, text: colors.text },
  }
  // The screens wait for the saved reads, so none starts a read the saved one should have answered.
  const [readsRestored, setReadsRestored] = useState(false)
  useEffect(() => {
    lastReads.restored.then(() => setReadsRestored(true))
  }, [])
  const ready = fontsLoaded && sessionLoaded && readsRestored

  // The native splash gives way at once to the animated one, drawn over the same blue and card.
  useEffect(() => {
    SplashScreen.hideAsync()
  }, [])

  return (
    <WithClerk>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider value={navigationTheme}>
          <AppOpening ready={ready} hasSavedReads={() => hasSavedHome(queryClient)}>
            <StatusBar style="auto" />
            <Stack
              screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
            >
              {/* Signing in opens the home; without a name the router takes the first free route. */}
              <Stack.Protected guard={!signedIn} redirectTo="(tabs)">
                <Stack.Screen name="(auth)/login" />
                <Stack.Screen name="(auth)/forgot-password" />
                <Stack.Screen name="(auth)/activate" />
              </Stack.Protected>
              <Stack.Protected guard={signedIn}>
                {/* The Super admin is no Group member: the platform's Groups in place of the tabs. */}
                <Stack.Protected guard={!isSuperAdmin} redirectTo="admin/index">
                  <Stack.Screen name="(tabs)" />
                </Stack.Protected>
                <Stack.Protected guard={isSuperAdmin} redirectTo="(tabs)">
                  <Stack.Screen name="admin/index" />
                  <Stack.Screen
                    name="admin/groups/new"
                    options={{ presentation: 'fullScreenModal' }}
                  />
                  <Stack.Screen name="admin/groups/[groupId]" />
                </Stack.Protected>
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
                <Stack.Screen
                  name="events/[id]/edit"
                  options={{ presentation: 'fullScreenModal' }}
                />
                <Stack.Screen name="events/[id]/timeline" />
                <Stack.Screen name="events/[id]/participants" />
                <Stack.Screen
                  name="events/[id]/order"
                  options={{ presentation: 'fullScreenModal' }}
                />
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
          </AppOpening>
        </ThemeProvider>
      </QueryClientProvider>
    </WithClerk>
  )
}
