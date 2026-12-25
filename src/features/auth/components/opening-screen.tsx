import { StatusBar } from 'expo-status-bar'
import { useRef } from 'react'
import {
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { AssemblingBrandMark, BrandMark, Button, Icon } from '@/shared/components/ui'
import { fonts, palette, textStyles } from '@/shared/theme'

import { LoadingBar } from './loading-bar'

/** The card's size on every opening screen and on the native splash (`imageWidth` in
 * app.json, drawn by scripts/brand-icons.py). */
const CARD = 76

/** Below this height (an iPhone SE) the text and the buttons move closer to fit. */
const SHORT_SCREEN = 700

type Props = {
  /** `animated` (D-Abertura-Animada), `slow` (D-Abertura-Demora) or `offline` (-SemConexao). */
  state: 'animated' | 'slow' | 'offline'
  onRetry: () => void
  /** Opens the app with the saved reads; absent when there is none. */
  onOpenOffline?: () => void
}

const TEXTS = {
  slow: {
    title: 'A conexão está lenta',
    withSaved:
      'Ainda estamos tentando. Se preferir, abra com a última versão salva neste aparelho.',
    withoutSaved: 'Ainda estamos tentando.',
  },
  offline: {
    title: 'Sem conexão',
    withSaved: 'Verifique a internet ou abra com a última versão salva neste aparelho.',
    withoutSaved: 'Verifique a internet e tente de novo.',
  },
}

/**
 * The opening's screens: the native splash's blue and white card, in the same place, so going from
 * one to the next doesn't show.
 */
export function OpeningScreen({ state, onRetry, onOpenOffline }: Props) {
  const insets = useSafeAreaInsets()
  const message = useRef<ScrollViewInstance>(null)
  const short = useWindowDimensions().height < SHORT_SCREEN

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <View style={styles.card}>
        {state === 'animated' ? <AssemblingBrandMark size={CARD} /> : <BrandMark size={CARD} />}
      </View>
      {state !== 'animated' && (
        <View
          style={[
            styles.below,
            { marginTop: CARD / 2 + (short ? 16 : 32) },
            { bottom: Math.max(short ? 20 : 40, insets.bottom + 6) },
          ]}
        >
          <ScrollView
            ref={message}
            style={styles.scroll}
            contentContainerStyle={styles.message}
            // With large text or a small screen it may not fit: the bar says there is more.
            indicatorStyle="white"
            persistentScrollbar
            onContentSizeChange={() => message.current?.flashScrollIndicators()}
          >
            {state === 'slow' ? (
              <LoadingBar />
            ) : (
              <Icon name="offline" color="#FFFFFF" size={26} strokeWidth={2} />
            )}
            <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.texts}>
              <Text accessibilityRole="header" style={styles.title}>
                {TEXTS[state].title}
              </Text>
              <Text style={styles.detail}>
                {onOpenOffline ? TEXTS[state].withSaved : TEXTS[state].withoutSaved}
              </Text>
            </View>
          </ScrollView>
          <View style={styles.actions}>
            <Button label="Tentar de novo" variant="onBlue" onPress={onRetry} />
            {onOpenOffline && (
              <Button label="Abrir sem conexão" variant="onBlueOutline" onPress={onOpenOffline} />
            )}
          </View>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.blue[700] },
  card: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  below: {
    position: 'absolute',
    top: '50%',
    left: 0,
    right: 0,
    // Centers the column below the card (auto margins only center on the web).
    alignItems: 'center',
    gap: 12,
    justifyContent: 'space-between',
  },
  // Phone-sized on a wide browser window.
  scroll: { width: '100%', maxWidth: 390, flexGrow: 0, flexShrink: 1 },
  message: { paddingHorizontal: 32, alignItems: 'center', gap: 12 },
  texts: { alignItems: 'center', gap: 12 },
  title: { ...textStyles.day, color: '#FFFFFF', textAlign: 'center' },
  detail: {
    fontFamily: fonts.sans400,
    fontSize: 15,
    lineHeight: 22,
    color: palette.blue[100],
    textAlign: 'center',
  },
  actions: { width: '100%', maxWidth: 390, paddingHorizontal: 20, gap: 12 },
})
