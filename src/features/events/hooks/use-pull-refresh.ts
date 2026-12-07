import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

/**
 * Pull to refresh for an Event's screens (PROJ-231): reads the Event and everything under it (its
 * schedule, its Participants) again. A failed read leaves the last one on screen, never throws.
 */
export function usePullRefresh(eventId: number) {
  const client = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const onRefresh = async () => {
    setRefreshing(true)
    try {
      await client.refetchQueries({ queryKey: ['events', eventId] })
    } finally {
      setRefreshing(false)
    }
  }
  return { refreshing, onRefresh }
}
