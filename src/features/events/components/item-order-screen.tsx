import { useRouter } from 'expo-router'
import { useState } from 'react'
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Button, Icon } from '@/shared/components/ui'
import { autoTone } from '@/shared/domain/auto-tone'
import { fonts, palette, spacing, textStyles, useTheme } from '@/shared/theme'

import type { Event } from '../api'
import { useIsSavingItemOrder, useSaveItemOrder } from '../hooks/use-item-order'
import { useSchedule } from '../hooks/use-schedule'
import {
  changedOrders,
  dropIndex,
  moveId,
  orderBlocks,
  withItemOrder,
  type OrderGroup,
} from '../item-order'
import type { EventItem, Schedule } from '../schemas'
import { EditableEvent, Waiting } from './editable-event'

/**
 * "Ordem" (D-Ordenar, PROJ-227, story 73): who writes the Event's items puts in order those the
 * time does not decide, each inside its own group: the General info, a day's items with no time,
 * and those at the same time. Nothing is written until "Salvar ordem", which goes back to the
 * Timeline already in the new order.
 */
export function ItemOrderScreen({ eventId }: { eventId: number }) {
  const schedule = useSchedule(eventId)
  return (
    <EditableEvent eventId={eventId}>
      {(event) =>
        schedule.data ? (
          <ItemOrder event={event} read={schedule.data} />
        ) : (
          <Waiting error={schedule.error} onRetry={() => schedule.refetch()} />
        )
      }
    </EditableEvent>
  )
}

function ItemOrder({ event, read }: { event: Event; read: Schedule }) {
  const { colors, badge } = useTheme()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const save = useSaveItemOrder(event.id)
  const saving = useIsSavingItemOrder(event.id)
  // By group; one whose items changed meanwhile no longer fits and is left out (`withItemOrder`).
  const [moved, setMoved] = useState<Record<string, number[]>>({})
  const [dragging, setDragging] = useState(false)
  const [spoken, setSpoken] = useState('')
  const tone = autoTone(event.id)
  const ordered = Object.values(moved).reduce(withItemOrder, read)
  const blocks = orderBlocks(ordered)

  const move = (group: OrderGroup, from: number, to: number) => {
    const ids = group.items.map((item) => item.id)
    setMoved((before) => ({ ...before, [group.key]: moveId(ids, from, to) }))
  }
  const speak = (text: string) => {
    if (Platform.OS === 'web') setSpoken(text)
    else AccessibilityInfo.announceForAccessibility(text)
  }
  const onSave = () => {
    const orders = changedOrders(read, ordered)
    if (orders.length > 0) save.mutate(orders)
    router.back()
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView
        scrollEnabled={!dragging}
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 8 }]}
      >
        <View style={styles.bar}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" style={styles.cancel}>
            <Text style={[textStyles.body, { color: colors.textMuted }]}>Cancelar</Text>
          </Pressable>
          <Text numberOfLines={1} style={[styles.eventName, { color: badge(tone).text }]}>
            {event.name}
          </Text>
        </View>
        <Text
          accessibilityRole="header"
          accessibilityLabel="Ordem"
          style={[textStyles.title, { color: colors.text }]}
        >
          Ordem<Text style={{ color: palette[tone][500] }}>·</Text>
        </Text>
        <Text style={[styles.intro, { color: colors.textMuted }]}>
          {blocks.length > 0
            ? 'Arraste onde a hora não decide. Mudar a ordem não avisa ninguém.'
            : 'Nada para ordenar: a hora já decide a ordem dos itens.'}
        </Text>
        {blocks.map((block) => (
          <View key={block.key} style={styles.block}>
            <Text accessibilityRole="header" style={[styles.heading, { color: colors.textMuted }]}>
              {block.heading}
            </Text>
            <View style={styles.rows}>
              {block.groups.map((group) => (
                <GroupRows
                  key={group.key}
                  group={group}
                  accent={palette[tone][500]}
                  onDragging={setDragging}
                  onMove={(from, to) => move(group, from, to)}
                  onSpeak={speak}
                />
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
      {Platform.OS === 'web' && (
        <Text accessibilityLiveRegion="polite" style={styles.spoken}>
          {spoken}
        </Text>
      )}
      {blocks.length > 0 && (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
          <Button label="Salvar ordem" loading={saving} onPress={onSave} />
        </View>
      )}
    </View>
  )
}

/** A row being dragged: which, where the finger took it, and how far it went. */
type Drag = { id: number; startY: number; dy: number }

/**
 * The rows of one group, which only trade places with each other: a row dragged by its handle stops
 * at the group's ends, and the ones it passes make room. The rows are only put in the new order
 * when it is dropped, so the one under the finger never leaves the screen's tree.
 */
function GroupRows({
  group: { items, time },
  accent,
  onDragging,
  onMove,
  onSpeak,
}: {
  group: OrderGroup
  accent: string
  onDragging: (dragging: boolean) => void
  onMove: (from: number, to: number) => void
  onSpeak: (text: string) => void
}) {
  const [heightById, setHeightById] = useState<Record<number, number>>({})
  const [drag, setDrag] = useState<Drag | null>(null)
  const heights = items.map((item) => heightById[item.id] ?? 0)
  const from = drag ? items.findIndex((item) => item.id === drag.id) : -1
  const span = (rows: number[]) => rows.reduce((sum, height) => sum + height + ROW_GAP, 0)
  const offset = drag
    ? Math.min(Math.max(drag.dy, -span(heights.slice(0, from))), span(heights.slice(from + 1)))
    : 0
  const to = from === -1 ? -1 : dropIndex(heights, ROW_GAP, from, offset)

  const shiftOf = (index: number) => {
    if (from === -1) return 0
    if (index === from) return offset
    const room = heights[from] + ROW_GAP
    if (index > from && index <= to) return -room
    if (index < from && index >= to) return room
    return 0
  }
  const end = () => {
    setDrag(null)
    onDragging(false)
  }
  const step = (index: number, next: number) => {
    if (next < 0 || next >= items.length) return
    onMove(index, next)
    onSpeak(`${items[index].name}, ${next + 1} de ${items.length}`)
  }

  return items.map((item, index) => (
    <OrderRow
      key={item.id}
      item={item}
      time={time}
      index={index}
      count={items.length}
      accent={accent}
      shift={shiftOf(index)}
      dragged={index === from}
      onHeight={(height) => setHeightById((before) => ({ ...before, [item.id]: height }))}
      onStep={(by) => step(index, index + by)}
      onGrab={(y) => {
        setDrag({ id: item.id, startY: y, dy: 0 })
        onDragging(true)
      }}
      onDrag={(y) => setDrag((before) => before && { ...before, dy: y - before.startY })}
      onDrop={() => {
        if (from !== -1 && to !== from) onMove(from, to)
        end()
      }}
      onLost={end}
    />
  ))
}

/**
 * One item, dragged by its handle. For who does not drag, with nothing more on screen: VoiceOver
 * and TalkBack offer "Mover para cima" and "Mover para baixo" on the row; on the web, the arrow
 * keys move it while its handle has the focus.
 */
function OrderRow({
  item,
  time,
  index,
  count,
  accent,
  shift,
  dragged,
  onHeight,
  onStep,
  onGrab,
  onDrag,
  onDrop,
  onLost,
}: {
  item: EventItem
  time: OrderGroup['time']
  index: number
  count: number
  accent: string
  shift: number
  dragged: boolean
  onHeight: (height: number) => void
  onStep: (by: 1 | -1) => void
  onGrab: (pageY: number) => void
  onDrag: (pageY: number) => void
  onDrop: () => void
  /** The system took the touch away: the row goes back to where it was. */
  onLost: () => void
}) {
  const { colors } = useTheme()
  const label = [time, item.name, `${index + 1} de ${count}`].filter(Boolean).join(', ')
  const forReader =
    Platform.OS === 'web'
      ? null
      : {
          accessible: true,
          accessibilityLabel: label,
          accessibilityActions: [
            ...(index > 0 ? [{ name: 'moveUp', label: 'Mover para cima' }] : []),
            ...(index < count - 1 ? [{ name: 'moveDown', label: 'Mover para baixo' }] : []),
          ],
          onAccessibilityAction: (e: { nativeEvent: { actionName: string } }) =>
            onStep(e.nativeEvent.actionName === 'moveUp' ? -1 : 1),
        }
  const forKeyboard =
    Platform.OS === 'web'
      ? {
          tabIndex: 0 as const,
          accessibilityRole: 'button' as const,
          accessibilityLabel: `Mover ${label}, com as setas para cima e para baixo`,
          onKeyDown: (e: { nativeEvent: { key: string }; preventDefault: () => void }) => {
            const by = ({ ArrowUp: -1, ArrowDown: 1 } as const)[e.nativeEvent.key]
            if (!by) return
            e.preventDefault()
            onStep(by)
          },
        }
      : null

  return (
    <View
      {...forReader}
      onLayout={(e) => onHeight(e.nativeEvent.layout.height)}
      style={[
        styles.row,
        { backgroundColor: colors.surface, transform: [{ translateY: shift }] },
        dragged && [styles.dragged, { borderColor: accent }],
      ]}
    >
      {time !== null && (
        <Text
          style={[
            time === 'a definir' ? styles.untimed : styles.time,
            { color: time === 'a definir' ? colors.textMuted : colors.text },
          ]}
        >
          {time}
        </Text>
      )}
      <Text style={[styles.name, { color: colors.text }]}>{item.name}</Text>
      <View
        testID={`drag-${item.id}`}
        {...forKeyboard}
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => {
          onGrab(e.nativeEvent.pageY)
          // On Android, keeps the list from taking the touch to scroll.
          return true
        }}
        onResponderMove={(e) => onDrag(e.nativeEvent.pageY)}
        onResponderRelease={onDrop}
        onResponderTerminationRequest={() => false}
        onResponderTerminate={onLost}
        style={[styles.handle, Platform.OS === 'web' && webHandle]}
      >
        <Icon name="drag" size={20} color={palette.gray[500]} strokeWidth={1.8} />
      </View>
    </View>
  )
}

const ROW_GAP = 8
/** The browser neither scrolls nor selects text while the handle is dragged. */
const webHandle = { cursor: 'grab', touchAction: 'none', userSelect: 'none' } as object as ViewStyle

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingBottom: 24, gap: 14 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  cancel: { minWidth: 72, height: spacing.touchTarget, justifyContent: 'center' },
  eventName: { flexShrink: 1, fontFamily: fonts.sans600, fontSize: 13 },
  intro: { marginTop: -8, fontFamily: fonts.sans400, fontSize: 14, lineHeight: 20 },
  block: { marginTop: 4, gap: 14 },
  heading: {
    fontFamily: fonts.sans700,
    fontSize: 13,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  rows: { gap: ROW_GAP },
  // The border is always there, seen only while dragged, so the row keeps its size.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: spacing.touchTarget,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'transparent',
    paddingVertical: 10.5,
    paddingHorizontal: 12.5,
  },
  dragged: { zIndex: 1, boxShadow: '0 12px 24px -14px rgba(53,32,83,0.5)' },
  untimed: { width: 52, fontFamily: fonts.sans600, fontSize: 12 },
  time: { width: 52, fontFamily: fonts.sans700, fontSize: 15 },
  name: { flex: 1, fontFamily: fonts.sans600, fontSize: 15 },
  // As tall as the row and wide enough to touch, its dots where the canvas has them.
  handle: {
    alignSelf: 'stretch',
    width: 44,
    marginVertical: -10.5,
    marginLeft: -12,
    marginRight: -12.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spoken: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
  footer: { paddingHorizontal: 20, paddingTop: 8 },
})
