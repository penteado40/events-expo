import { Fragment, useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { Icon, Sheet } from '@/shared/components/ui'
import { GROUP_ROLE_LABELS } from '@/shared/domain/group-role'
import { initials } from '@/shared/domain/initials'
import { fonts, palette, spacing, useTheme } from '@/shared/theme'

import type { CurrentGroup } from '../current-group'

/**
 * Where a Group's note in the sheet comes from ("4 Events próximos"): given the Group, it renders
 * `render` with the note, or with null while there is none (yet). Another feature supplies it.
 */
export type GroupNoteSource = (
  group: CurrentGroup,
  render: (note: string | null) => ReactNode,
) => ReactNode

const noNote: GroupNoteSource = (_group, render) => render(null)

type Props = {
  current: CurrentGroup
  options: CurrentGroup[]
  onChoose: (groupId: number) => void
  /** Beside each Group's role: what lies ahead there. */
  withGroupNote?: GroupNoteSource
}

/** The Group pill of the header and its "Seus Groups" sheet (D-TrocarGroup). */
export function GroupSwitcher({ current, options, onChoose, withGroupNote = noNote }: Props) {
  const { colors } = useTheme()
  const [open, setOpen] = useState(false)

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${current.name}, trocar de Group`}
        style={({ pressed }) => [styles.pill, pressed && { opacity: 0.75 }]}
      >
        <Text numberOfLines={1} style={styles.pillLabel}>
          {current.name}
        </Text>
        <Icon name="chevronDown" color="#FFFFFF" size={16} strokeWidth={2.2} />
      </Pressable>

      <Sheet visible={open} title="Seus Groups" onClose={() => setOpen(false)}>
        {options.map((group) => (
          <Fragment key={group.id}>
            {withGroupNote(group, (note) => {
              const selected = group.id === current.id
              const subtitle = [GROUP_ROLE_LABELS[group.role], note].filter(Boolean).join(' · ')
              return (
                <Pressable
                  onPress={() => {
                    onChoose(group.id)
                    setOpen(false)
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${group.name}, ${subtitle}`}
                  accessibilityState={{ selected }}
                  style={[
                    styles.option,
                    selected
                      ? { backgroundColor: colors.surfaceBrand, borderColor: colors.action }
                      : { backgroundColor: colors.bg, borderColor: 'transparent' },
                  ]}
                >
                  <View
                    style={[
                      styles.mark,
                      { backgroundColor: selected ? colors.action : palette.gray[500] },
                    ]}
                  >
                    <Text style={styles.markLabel}>{initials(group.name)}</Text>
                  </View>
                  <View style={styles.optionText}>
                    <Text style={[styles.optionName, { color: colors.text }]}>{group.name}</Text>
                    <Text style={[styles.optionRole, { color: colors.textMuted }]}>{subtitle}</Text>
                  </View>
                  {selected && (
                    <Icon name="check" color={colors.action} size={22} strokeWidth={2.4} />
                  )}
                </Pressable>
              )
            })}
          </Fragment>
        ))}
        <Text style={[styles.hint, { color: colors.textMuted }]}>
          Para entrar em outro Group, peça um convite à produção dele.
        </Text>
      </Sheet>
    </>
  )
}

const styles = StyleSheet.create({
  pill: {
    height: spacing.touchTarget,
    maxWidth: 240,
    borderRadius: 22,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(255,255,255,0.14)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pillLabel: { flexShrink: 1, fontFamily: fonts.sans600, fontSize: 14, color: '#FFFFFF' },
  option: {
    padding: 12,
    borderRadius: 18,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  mark: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markLabel: { fontFamily: fonts.sans700, fontSize: 15, color: '#FFFFFF' },
  optionText: { flex: 1 },
  optionName: { fontFamily: fonts.sans600, fontSize: 16 },
  optionRole: { fontFamily: fonts.sans400, fontSize: 13 },
  hint: { fontFamily: fonts.sans400, fontSize: 13, textAlign: 'center' },
})
