import { Pressable, StyleSheet, Text, View } from 'react-native'

import { Icon } from '@/shared/components/ui'
import { autoTone } from '@/shared/domain/auto-tone'
import { initials } from '@/shared/domain/initials'
import { plural } from '@/shared/domain/plural'
import { fonts, palette, useTheme } from '@/shared/theme'

import type { Team } from '../api'
import {
  audienceReach,
  copyTeam,
  setAudienceKind,
  teamCopied,
  teamParticipants,
  togglePerson,
  uncopyTeam,
  type AudienceDraft,
  type FieldDraft,
  type PersonChoice,
} from '../item-draft'
import { AUDIENCE_KIND_LABELS } from './audience-sheet'

type Props = {
  audience: AudienceDraft
  /** The item's Fields as edited: whoever is in a Field of people counts too. */
  fields: readonly FieldDraft[]
  participants: readonly PersonChoice[]
  teams: readonly Team[]
  error?: string
  onChange: (audience: AudienceDraft) => void
  /** "+ pessoa": the sheet where someone avulso is chosen. */
  onMore: () => void
}

/**
 * "Quem vê" in the editor (D-Editar): how many of those going it reaches, "15 de 20 vão"; a chip
 * for "Todos" with how many go and one per Team with someone going, copied in or taken out at a
 * press; the chosen people, each taken out with ×; and "+ pessoa", for the sheet.
 */
export function AudienceChips({
  audience,
  fields,
  participants,
  teams,
  error,
  onChange,
  onMore,
}: Props) {
  const theme = useTheme()
  const { colors } = theme
  const danger = theme.badge('red').text
  const going = participants.map((p) => p.userId)
  const reach = audienceReach(audience, fields, going)
  const everyone = audience.kind === 'ALL'
  const withPeople = teams.filter((team) => teamParticipants(team, going).length > 0)
  const chosen = everyone
    ? []
    : participants.filter((person) => audience.userIds.includes(person.userId))

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <View style={styles.top}>
        <Text style={[styles.title, { color: colors.text }]}>Quem vê</Text>
        <Text accessibilityLiveRegion="polite" style={[styles.reach, { color: colors.textMuted }]}>
          {`${reach} de ${going.length} vão`}
        </Text>
      </View>

      <View style={styles.grid}>
        <Chip
          label="Todos"
          accessibilityLabel={`${AUDIENCE_KIND_LABELS.ALL}, ${plural(going.length, 'pessoa', 'pessoas')}`}
          caption={String(going.length)}
          pressed={everyone}
          circle={everyone ? colors.action : palette.blue[100]}
          ink={everyone ? colors.onAction : palette.blue[700]}
          onPress={() => onChange(setAudienceKind(audience, 'ALL'))}
        />
        {withPeople.map((team) => {
          const copied = !everyone && teamCopied(audience, team, going)
          const chip = theme.teamChip(autoTone(team.id))
          return (
            <Chip
              key={team.id}
              label={initials(team.name)}
              accessibilityLabel={team.name}
              caption={team.name}
              pressed={copied}
              circle={copied ? chip.text : chip.bg}
              ink={copied ? colors.surface : chip.text}
              captionInk={copied ? chip.text : undefined}
              onPress={() =>
                onChange(
                  copied
                    ? uncopyTeam(audience, team, going)
                    : copyTeam(
                        everyone ? { kind: 'SELECTED', userIds: [] } : audience,
                        team,
                        going,
                      ),
                )
              }
            />
          )
        })}
      </View>

      <View style={styles.people}>
        {chosen.map((person) => (
          <Pressable
            key={person.userId}
            onPress={() => onChange(togglePerson(audience, person.userId))}
            accessibilityRole="button"
            accessibilityLabel={`Tirar ${person.name} de Quem vê`}
            hitSlop={6}
            style={[styles.person, { backgroundColor: colors.divider }]}
          >
            <Text style={[styles.personLabel, { color: colors.text }]}>
              {`${person.name.split(' ')[0]} ×`}
            </Text>
          </Pressable>
        ))}
        <Pressable
          onPress={onMore}
          accessibilityRole="button"
          accessibilityLabel="+ pessoa"
          hitSlop={6}
          style={[styles.more, { borderColor: colors.border }]}
        >
          <Text style={[styles.moreLabel, { color: colors.textMuted }]}>+ pessoa</Text>
        </Pressable>
      </View>

      {error && (
        <Text accessibilityLiveRegion="polite" style={[styles.error, { color: danger }]}>
          {error}
        </Text>
      )}
    </View>
  )
}

function Chip({
  label,
  accessibilityLabel,
  caption,
  pressed,
  circle,
  ink,
  captionInk,
  onPress,
}: {
  label: string
  accessibilityLabel: string
  caption: string
  pressed: boolean
  circle: string
  ink: string
  captionInk?: string
  onPress: () => void
}) {
  const { colors } = useTheme()
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: pressed }}
      style={styles.chip}
    >
      <View style={[styles.circle, { backgroundColor: circle }]}>
        {pressed && label !== 'Todos' ? (
          <Icon name="check" color={ink} size={22} strokeWidth={2.4} />
        ) : (
          <Text style={[styles.circleLabel, { color: ink }]}>{label}</Text>
        )}
      </View>
      <Text
        numberOfLines={1}
        style={[
          styles.caption,
          pressed
            ? { color: captionInk ?? colors.text, fontFamily: fonts.sans700 }
            : { color: colors.textMuted },
        ]}
      >
        {caption}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, padding: 14, gap: 12, marginTop: 4 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  title: { fontFamily: fonts.sans700, fontSize: 17 },
  reach: { fontFamily: fonts.sans400, fontSize: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10 },
  chip: { width: '20%', alignItems: 'center', gap: 5 },
  circle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleLabel: { fontFamily: fonts.sans700, fontSize: 13 },
  caption: { fontFamily: fonts.sans400, fontSize: 12, maxWidth: '100%' },
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  person: {
    minHeight: 32,
    borderRadius: 16,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  personLabel: { fontFamily: fonts.sans600, fontSize: 13 },
  more: {
    minHeight: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  moreLabel: { fontFamily: fonts.sans400, fontSize: 13 },
  error: { fontFamily: fonts.sans400, fontSize: 13, lineHeight: 18 },
})
