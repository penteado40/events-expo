import { StyleSheet, View } from 'react-native'

import { ErrorState, ListSkeleton, Notice } from '@/shared/components/ui'
import { canEditEvent, roleIn, writesEvents } from '@/shared/domain/group-role'
import { loadErrorMessage } from '@/shared/lib/api-error'
import { useSession } from '@/shared/session'
import { useTheme } from '@/shared/theme'

import type { Event } from '../api'
import { useEvent } from '../hooks/use-event'

/**
 * The editor only for someone who writes the Event's items; anyone else is told so, and so is the
 * Owner of a Cancelled Event, frozen.
 */
export function EditableEvent({
  eventId,
  children,
}: {
  eventId: number
  children: (event: Event) => React.ReactNode
}) {
  const event = useEvent(eventId)
  const user = useSession((state) => state.session?.user)
  const role = event.data && user ? roleIn(user, event.data.groupId) : null
  if (event.data && role && canEditEvent(role, event.data)) return children(event.data)
  const refused = !event.data
    ? null
    : role && event.data.cancelled && writesEvents(role)
      ? 'O Event está cancelado. Descancele para editar os itens.'
      : 'Você não pode editar os itens deste Event.'
  return <Waiting error={event.error} refused={refused} onRetry={() => event.refetch()} />
}

/** What shows instead of the editor: why it is not open, an error, or the reading going on. */
export function Waiting({
  error,
  refused = null,
  gone = false,
  onRetry,
}: {
  error?: Error | null
  /** Why the editor is not open, when it is not. */
  refused?: string | null
  gone?: boolean
  onRetry: () => void
}) {
  const { colors } = useTheme()
  return (
    <View style={[styles.screen, styles.padded, { backgroundColor: colors.bg }]}>
      {refused ? (
        <Notice message={refused} alert={false} />
      ) : gone ? (
        <Notice message="Este item não existe mais." alert={false} />
      ) : error ? (
        <ErrorState message={loadErrorMessage(error)} onRetry={onRetry} />
      ) : (
        <ListSkeleton />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  padded: { padding: 20, paddingTop: 80 },
})
