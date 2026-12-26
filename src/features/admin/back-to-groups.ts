import type { useRouter } from 'expo-router'

/** Back, or to the platform's Groups when the screen was opened by its address (web reload). */
export function backToGroups(router: ReturnType<typeof useRouter>) {
  if (router.canGoBack()) router.back()
  else router.replace('/admin')
}
