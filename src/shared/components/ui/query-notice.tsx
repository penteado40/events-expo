import { OfflineNotice } from './offline-notice'

type Query = {
  error: unknown
  data: unknown
  dataUpdatedAt: number
  refetch: () => unknown
}

/**
 * The notice for a query whose new read failed while the last one is on screen (PROJ-231); nothing
 * otherwise. A failure with nothing to show is the screen's `ErrorState`.
 */
export function QueryNotice({ query }: { query: Query }) {
  if (!query.error || query.data === undefined) return null
  return (
    <OfflineNotice
      readAt={query.dataUpdatedAt}
      error={query.error}
      onRetry={() => void query.refetch()}
    />
  )
}
