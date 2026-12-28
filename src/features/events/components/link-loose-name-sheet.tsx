import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'

import { Badge, Button, Notice, Sheet } from '@/shared/components/ui'
import { dayHeading } from '@/shared/domain/local-dates'
import { plural } from '@/shared/domain/plural'
import { ApiError, errorMessage } from '@/shared/lib/api-error'
import { fonts, spacing, textStyles, useTheme } from '@/shared/theme'

import type { Event, EventItem } from '../api'
import { useLinkLooseName } from '../hooks/use-item-writes'
import type { PersonChoice } from '../item-draft'
import { ITEM_STATE_MARKS } from '../item-state'
import { PersonAvatar } from './person-avatar'

type Props = {
  visible: boolean
  event: Event
  /** The loose name, as the Fields have it. */
  name: string
  /** The items the link changes, all of them, shown before it is confirmed. */
  items: EventItem[]
  /** The items are being read again: not confirmed before all of them show. */
  reading: boolean
  participants: PersonChoice[]
  onLinked: (person: PersonChoice) => void
  onClose: () => void
}

/**
 * "Vincular a uma pessoa" (PROJ-232): first who, among the Participants; then what changes, since
 * the link is made at once in the whole Event, whatever becomes of the item being edited. The Personal
 * notes of the name go to the person, who may read them from then on (PROJ-204): each shows under
 * its item, and a warning says so.
 */
export function LinkLooseNameSheet({
  visible,
  event,
  name,
  items,
  reading,
  participants,
  onLinked,
  onClose,
}: Props) {
  const { colors, badge } = useTheme()
  const [person, setPerson] = useState<PersonChoice | null>(null)
  const link = useLinkLooseName(event)
  const choose = (chosen: PersonChoice | null) => {
    link.reset()
    setPerson(chosen)
  }

  if (!person) {
    return (
      <Sheet visible={visible} title={`Vincular ${name}`} onClose={onClose}>
        <ScrollView style={styles.list}>
          {participants.map((choice, index) => (
            <Pressable
              key={choice.userId}
              onPress={() => choose(choice)}
              accessibilityRole="button"
              accessibilityLabel={`Vincular a ${choice.name}`}
              style={[
                styles.person,
                index > 0 && { borderTopColor: colors.divider, borderTopWidth: 1 },
              ]}
            >
              <PersonAvatar person={choice} />
              <Text style={[styles.personName, { color: colors.text }]}>{choice.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <Text style={[textStyles.caption, { color: colors.textMuted }]}>
          Só quem vai ao Event aparece aqui. Se falta alguém, adicione antes em Participants.
        </Text>
      </Sheet>
    )
  }

  const confirm = () =>
    link.mutate({ name, userId: person.userId }, { onSuccess: () => onLinked(person) })
  // The name in the Fields the person is already in: it leaves, and its note joins theirs.
  const alreadyIn = items.flatMap((item) =>
    item.fields.flatMap((f) =>
      f.type === 'PEOPLE' && f.people.some((p) => p.userId === person.userId)
        ? f.people.filter((p) => p.userId === null && p.name === name)
        : [],
    ),
  )
  const leaving = alreadyIn.some((p) => p.personalNote)
    ? 'sai e a nota dele se junta à que já houver'
    : 'só sai'
  const notes = items.flatMap((item) => notesOf(name, item)).length
  const gold = badge('gold')
  return (
    <Sheet visible={visible} title={`Vincular a ${person.name}?`} onClose={onClose}>
      <Text style={[textStyles.body, { color: colors.text }]}>
        {`${name} vira ${person.name} em ${plural(items.length, 'item', 'itens')} deste Event:`}
      </Text>
      <ScrollView style={styles.items}>
        {items.map((item, index) => (
          <ItemRow key={item.id} item={item} notes={notesOf(name, item)} first={index === 0} />
        ))}
      </ScrollView>
      <Text style={[textStyles.caption, { color: colors.textMuted }]}>
        {[
          reachText(person.name, event, items),
          alreadyIn.length > 0 &&
            `No Field em que ${person.name} já está, o nome solto ${leaving}.`,
          'A troca vale na hora, mesmo sem salvar o item, e não dá para desfazer de uma vez.',
        ]
          .filter(Boolean)
          .join(' ')}
      </Text>
      {notes > 0 && (
        <Text
          style={[
            textStyles.caption,
            styles.warning,
            { color: gold.text, backgroundColor: gold.bg },
          ]}
        >
          {notes === 1
            ? `A nota de ${name} passa para ${person.name}, que vai poder lê-la.`
            : `As notas de ${name} passam para ${person.name}, que vai poder lê-las.`}
        </Text>
      )}
      {link.isError && <Notice message={failureText(link.error, person.name)} />}
      <Button
        label="Vincular"
        loading={link.isPending || reading}
        disabled={items.length === 0}
        onPress={confirm}
      />
      <Button
        label="Voltar"
        variant="link"
        disabled={link.isPending}
        onPress={() => choose(null)}
      />
    </Sheet>
  )
}

/** The Personal notes the loose name has in an item, one at most in each Field. */
const notesOf = (name: string, item: EventItem): string[] =>
  item.fields.flatMap((field) =>
    field.type === 'PEOPLE'
      ? field.people.flatMap((p) =>
          p.userId === null && p.name === name && p.personalNote ? [p.personalNote] : [],
        )
      : [],
  )

/** Who is in a Field sees its item, but nobody sees a Draft, the Event's or the item's. */
function reachText(person: string, event: Event, items: EventItem[]): string {
  const those = items.length === 1 ? 'esse item' : 'esses itens'
  if (event.state === 'DRAFT') return `${person} vê ${those} quando o Event for publicado.`
  const drafts = items.filter((item) => item.state === 'DRAFT').length
  if (drafts === items.length) return `${person} vê ${those} depois de publicar.`
  return `${person} passa a ver ${those}${drafts > 0 ? ' (os em rascunho, só depois de publicados)' : ''}.`
}

function failureText(error: unknown, person: string): string {
  if (error instanceof ApiError && error.code === 'NOT_A_PARTICIPANT') {
    return `${person} não vai mais ao Event. Volte e escolha outra pessoa.`
  }
  if (error instanceof ApiError && error.code === 'PERSONAL_NOTES_TOO_LONG') {
    return 'As notas dos dois juntas passam de 500 caracteres. Encurte uma delas e vincule de novo.'
  }
  if (error instanceof ApiError && error.code === 'NOT_FOUND') {
    return 'Este nome solto não está mais em nenhum Field do Event.'
  }
  return errorMessage(error)
}

function ItemRow({ item, notes, first }: { item: EventItem; notes: string[]; first: boolean }) {
  const { colors } = useTheme()
  const mark = ITEM_STATE_MARKS[item.state]
  const struck = item.state === 'CANCELLED' && styles.struck
  const muted = { color: item.state === 'CANCELLED' ? colors.textMuted : colors.text }
  return (
    <View
      style={[
        styles.item,
        // The time and the badge beside the name, not halfway down the note.
        notes.length > 0 && styles.itemWithNotes,
        !first && { borderTopColor: colors.divider, borderTopWidth: 1 },
      ]}
    >
      <View style={styles.when}>
        <Text style={[styles.day, { color: colors.textMuted }]}>
          {item.when ? dayHeading(item.when.date) : 'sem dia'}
        </Text>
        {item.when?.time ? (
          <Text style={[styles.time, muted, struck]}>{item.when.time}</Text>
        ) : (
          item.when && <Text style={[styles.day, { color: colors.textMuted }]}>a definir</Text>
        )}
      </View>
      <View style={styles.itemText}>
        <Text numberOfLines={1} style={[styles.itemName, muted, struck]}>
          {item.name}
        </Text>
        {notes.map((note, index) => (
          <Text key={index} style={[textStyles.caption, { color: colors.textMuted }]}>
            {`Nota: ${note}`}
          </Text>
        ))}
      </View>
      {mark && <Badge label={mark.badge} tone={mark.tone} />}
    </View>
  )
}

const styles = StyleSheet.create({
  list: { maxHeight: 420 },
  person: {
    minHeight: spacing.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  personName: { flex: 1, fontFamily: fonts.sans600, fontSize: 15 },
  warning: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, overflow: 'hidden' },
  items: { maxHeight: 260, flexGrow: 0 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  itemWithNotes: { alignItems: 'flex-start' },
  when: { width: 52 },
  day: { fontFamily: fonts.sans400, fontSize: 12 },
  time: { fontFamily: fonts.mono500, fontSize: 14 },
  itemText: { flex: 1, gap: 2 },
  itemName: { fontFamily: fonts.sans600, fontSize: 14 },
  struck: { textDecorationLine: 'line-through' },
})
