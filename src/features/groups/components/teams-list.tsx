import { Pressable, StyleSheet, Text, View } from 'react-native'

import { Avatar, Icon } from '@/shared/components/ui'
import { autoTone } from '@/shared/domain/auto-tone'
import { plural } from '@/shared/domain/plural'
import { fonts, palette, textStyles, useTheme, type Tone } from '@/shared/theme'

import type { TeamSummary } from '../people-and-teams'

type Props = {
  teams: TeamSummary[]
  /** Opens the Team (D-Team). */
  onOpen: (teamId: number) => void
}

/** The Teams tab (D-Teams): a card per Team, opening it, and what choosing one means. */
export function TeamsList({ teams, onOpen }: Props) {
  const { colors, cover } = useTheme()

  return (
    <View style={styles.list}>
      {teams.length === 0 ? (
        <Text style={[textStyles.body, styles.empty, { color: colors.textMuted }]}>
          Nenhum Team neste Group ainda.
        </Text>
      ) : (
        <View style={styles.grid}>
          {teams.map((team) => {
            const [from, to] = cover(autoTone(team.id))
            const count = plural(team.memberCount, 'pessoa', 'pessoas')
            return (
              <Pressable
                key={team.id}
                onPress={() => onOpen(team.id)}
                accessibilityRole="button"
                accessibilityLabel={`${team.name}, ${count}`}
                style={[styles.card, { backgroundColor: colors.surface }]}
              >
                <View
                  style={[
                    styles.cover,
                    { backgroundImage: `linear-gradient(135deg, ${from}, ${to})` },
                  ]}
                />
                <View style={styles.body}>
                  <Text style={[styles.name, { color: colors.text }]}>{team.name}</Text>
                  <Text style={[textStyles.caption, { color: colors.textMuted }]}>{count}</Text>
                  <Faces names={team.memberNames} tone={autoTone(team.id)} />
                </View>
              </Pressable>
            )
          })}
        </View>
      )}
      <View style={[styles.info, { backgroundColor: colors.surfaceBrand }]}>
        <Icon name="alert" color={colors.link} size={18} />
        <Text style={[textStyles.caption, styles.infoText, { color: colors.text }]}>
          Um Team é um atalho. Ao escolher um Team num item ou nos Participants, entram as pessoas
          dele naquele momento; mudar o Team depois não muda o que já foi montado.
        </Text>
      </View>
    </View>
  )
}

/** How many faces a Team's card stacks before "+N" (D-Teams). */
const FACES = 2

/** The first faces of a Team, stacked, and how many more: "LU JA +12" (D-Teams). Decorative. */
function Faces({ names, tone }: { names: string[]; tone: Tone }) {
  const { colors, teamChip } = useTheme()
  if (names.length === 0) return null
  const rest = names.length - FACES
  return (
    <View style={styles.faces}>
      {names.slice(0, FACES).map((name, i) => (
        <View key={`${name}-${i}`} style={i > 0 && styles.stacked}>
          <Avatar
            name={name}
            size={26}
            background={teamChip(tone).bg}
            color={colors.text}
            outline={colors.surface}
          />
        </View>
      ))}
      {rest > 0 && (
        <View
          style={[
            styles.more,
            styles.stacked,
            { backgroundColor: palette[tone][700], borderColor: colors.surface },
          ]}
        >
          <Text style={styles.moreLabel}>{`+${rest}`}</Text>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  list: { gap: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { flexBasis: '47%', flexGrow: 1, borderRadius: 22, overflow: 'hidden' },
  cover: { height: 70 },
  body: { paddingVertical: 12, paddingHorizontal: 14, gap: 4 },
  name: { fontFamily: fonts.sans700, fontSize: 18 },
  faces: { flexDirection: 'row', marginTop: 4 },
  stacked: { marginLeft: -8 },
  more: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreLabel: { fontFamily: fonts.sans700, fontSize: 10, color: '#FFFFFF' },
  info: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 16 },
  infoText: { flex: 1, lineHeight: 19 },
  empty: { paddingVertical: 24, textAlign: 'center' },
})
