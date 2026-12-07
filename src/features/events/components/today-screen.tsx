import { Text } from 'react-native'

import { EmptyScreen, ErrorState, ListSkeleton } from '@/shared/components/ui'
import { loadErrorMessage } from '@/shared/lib/api-error'
import { textStyles, useTheme } from '@/shared/theme'

import { useGroupEvents } from '../hooks/use-group-events'
import { todayEvent } from '../today-event'
import { TimelineScreen } from './timeline-screen'

/**
 * "Hoje" (PROJ-231): the Timeline of the Event happening now, or of the next one the person goes
 * to, inside the Group's tab. With none, a line saying so.
 */
export function TodayScreen({ groupId }: { groupId: number }) {
  const { colors } = useTheme()
  const events = useGroupEvents(groupId)
  const event = events.data ? todayEvent(events.data, new Date()) : null

  if (event) return <TimelineScreen eventId={event.id} embedded />

  return (
    <EmptyScreen title="Hoje">
      {events.data ? (
        <Text style={[textStyles.body, { color: colors.textMuted }]}>
          Você não tem nenhum Event em andamento nem marcado.
        </Text>
      ) : events.error ? (
        <ErrorState message={loadErrorMessage(events.error)} onRetry={() => events.refetch()} />
      ) : (
        <ListSkeleton />
      )}
    </EmptyScreen>
  )
}
