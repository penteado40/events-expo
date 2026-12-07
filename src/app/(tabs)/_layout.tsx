import { Tabs } from 'expo-router/js-tabs'

import { FloatingTabBar, Icon } from '@/shared/components/ui'
import { useTheme } from '@/shared/theme'

/**
 * The Group's tabs: Início, Agora, Pessoas, on the floating blue bar. The Perfil is no tab: it opens
 * over them from the avatar on Início (`/profile`).
 */
export default function TabsLayout() {
  const { colors } = useTheme()

  return (
    <Tabs
      // Back from another tab returns to Início.
      backBehavior="initialRoute"
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        animation: 'fade',
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Início', tabBarIcon: (props) => <Icon name="home" {...props} /> }}
      />
      <Tabs.Screen
        name="today"
        options={{ title: 'Agora', tabBarIcon: (props) => <Icon name="today" {...props} /> }}
      />
      <Tabs.Screen
        name="people"
        options={{ title: 'Pessoas', tabBarIcon: (props) => <Icon name="people" {...props} /> }}
      />
    </Tabs>
  )
}
