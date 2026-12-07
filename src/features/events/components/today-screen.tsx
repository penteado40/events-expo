import { useQueries } from '@tanstack/react-query'
import { Text } from 'react-native'

import { EmptyScreen, ErrorState, ListSkeleton } from '@/shared/components/ui'
import { loadErrorMessage } from '@/shared/lib/api-error'
import { textStyles, useTheme } from '@/shared/theme'

import { eventsRepository } from '../api'
import { eventQueryKey } from '../hooks/use-event'
import { useGroupEvents } from '../hooks/use-group-events'
import { participationToLookUp, todayEvent } from '../today-event'
import { TimelineScreen } from './timeline-screen'

/**
 * "Hoje" (PROJ-231): the Timeline of the Event happening now, or of the next one the person goes
 * to, inside the Group's tab. The Group's list does not say where they go, so the Events it leaves
 * open are read one by one first. With none to open, a line saying so.
 */
export function TodayScreen({ groupId }: { groupId: number }) {
  const { colors } = useTheme()
  const events = useGroupEvents(groupId)
  const now = new Date()
  const unknown = events.data ? participationToLookUp(events.data, now) : []
  const lookups = useQueries({
    queries: unknown.map((e) => ({
      queryKey: eventQueryKey(e.id),
      queryFn: () => eventsRepository.get(e.id),
    })),
  })
  const looking = lookups.some((lookup) => lookup.isPending)
  const known = events.data?.map((e) => lookups.find((l) => l.data?.id === e.id)?.data ?? e)
  const event = known && !looking ? todayEvent(known, now) : null

  if (event) return <TimelineScreen eventId={event.id} embedded />

  return (
    <EmptyScreen title="Hoje">
      {events.data && !looking ? (
        <Text style={[textStyles.body, { color: colors.textMuted }]}>
          Você não tem nenhum Event em andamento nem marcado.
        </Text>
      ) : events.error && !events.data ? (
        <ErrorState message={loadErrorMessage(events.error)} onRetry={() => events.refetch()} />
      ) : (
        <ListSkeleton />
      )}
    </EmptyScreen>
  )
}
