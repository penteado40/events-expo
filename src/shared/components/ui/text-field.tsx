import { useState, type ReactNode } from 'react'
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native'

import { fonts, palette, useTheme } from '@/shared/theme'

/**
 * `cover`: on an Event's colored cover, as "Dia" and "Hora" of D-Editar, a translucent box with
 * white text.
 */
export type TextFieldVariant = 'surface' | 'cover'

type Props = Omit<TextInputProps, 'style' | 'placeholderTextColor'> & {
  label: string
  /** What is wrong with the value: the box turns red and says it below. */
  error?: string | null
  /** A control at the right of the box, like the calendar of a date. */
  accessory?: ReactNode
  variant?: TextFieldVariant
}

/** Media kit, Campos: the label inside the box, both blue while focused, red with an error. */
export function TextField({
  label,
  error,
  accessory,
  variant = 'surface',
  onFocus,
  onBlur,
  ...input
}: Props) {
  const { colors, badge } = useTheme()
  const [focused, setFocused] = useState(false)
  const onCover = variant === 'cover'
  const danger = onCover ? palette.red[100] : badge('red').text
  const accent = error ? danger : focused ? (onCover ? '#FFFFFF' : colors.link) : undefined

  return (
    <View style={styles.field}>
      <View
        style={[
          styles.box,
          onCover
            ? { borderColor: accent ?? 'transparent', backgroundColor: COVER_BOX }
            : { borderColor: accent ?? colors.border, backgroundColor: colors.surface },
        ]}
      >
        <View style={styles.text}>
          <Text
            style={[styles.label, { color: onCover ? COVER_LABEL : (accent ?? colors.textMuted) }]}
          >
            {label}
          </Text>
          <TextInput
            {...input}
            accessibilityLabel={label}
            onFocus={(event) => {
              setFocused(true)
              onFocus?.(event)
            }}
            onBlur={(event) => {
              setFocused(false)
              onBlur?.(event)
            }}
            placeholderTextColor={onCover ? COVER_LABEL : palette.gray[500]}
            style={[styles.input, onCover ? styles.coverInput : { color: colors.text }]}
          />
        </View>
        {accessory}
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={[styles.error, { color: danger }]}>
          {error}
        </Text>
      ) : null}
    </View>
  )
}

const COVER_BOX = 'rgba(255,255,255,0.16)'
const COVER_LABEL = 'rgba(255,255,255,0.78)'

const styles = StyleSheet.create({
  field: { gap: 6 },
  box: {
    borderWidth: 1.5,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  text: { flex: 1, gap: 2 },
  label: { fontFamily: fonts.sans600, fontSize: 12 },
  input: { fontFamily: fonts.sans400, fontSize: 16, padding: 0, minHeight: 24 },
  coverInput: { fontFamily: fonts.sans600, color: '#FFFFFF' },
  error: { fontFamily: fonts.sans400, fontSize: 13, lineHeight: 18 },
})
