import { Stack } from 'expo-router'
import { Tabs } from 'expo-router/js-tabs'
import { renderRouter, screen, testRouter } from 'expo-router/testing-library'
import { Text } from 'react-native'

import { useIsTabSelected } from '../use-is-tab-selected'

function Today() {
  return <Text>{useIsTabSelected() ? 'Agora escolhida' : 'Agora deixada'}</Text>
}

/** Whichever screen is in front: the ones behind stay mounted, hidden. */
const today = (text: string) => screen.queryByText(text, { includeHiddenElements: true })

it('tells the tab chosen: not after another one is, still with a screen opened over the tabs', async () => {
  await renderRouter(
    {
      _layout: () => <Stack />,
      '(tabs)/_layout': () => (
        <Tabs>
          <Tabs.Screen name="index" />
          <Tabs.Screen name="today" />
        </Tabs>
      ),
      '(tabs)/index': () => <Text>Início</Text>,
      '(tabs)/today': Today,
      item: () => <Text>Item</Text>,
    },
    { initialUrl: '/today' },
  )
  expect(today('Agora escolhida')).not.toBeNull()

  await testRouter.push('/item')
  expect(screen).toHavePathname('/item')
  expect(today('Agora escolhida')).not.toBeNull()

  await testRouter.back()
  await testRouter.navigate('/')
  expect(screen).toHavePathname('/')
  expect(today('Agora deixada')).not.toBeNull()

  // The Event opened from another tab: this one stays left.
  await testRouter.push('/item')
  expect(today('Agora deixada')).not.toBeNull()

  await testRouter.back()
  await testRouter.navigate('/today')
  expect(today('Agora escolhida')).not.toBeNull()
})
