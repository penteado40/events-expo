import { useNavigation, useRoute } from 'expo-router'
import { useEffect, useState } from 'react'

type TabsState = { index: number; routes: { key: string }[] }

/**
 * Whether the tab this screen is in is the one chosen. Unlike `useIsFocused`, still true with
 * another screen opened over the tabs: the person did not leave the tab.
 */
export function useIsTabSelected() {
  const navigation = useNavigation()
  const { key } = useRoute()
  const [selected, setSelected] = useState(true)

  useEffect(
    () =>
      navigation.addListener('state', ({ data }: { data: { state: TabsState } }) =>
        setSelected(data.state.routes[data.state.index]?.key === key),
      ),
    [navigation, key],
  )
  return selected
}
