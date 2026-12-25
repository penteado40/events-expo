import { isFinished } from '@/shared/domain/local-dates'

import type { Event } from './schemas'

/**
 * Whether the Event's screens show it as over ("ENCERRADO", "Participants", "na lista"): a Finished
 * event, unless Cancelled, which never happened and stays as it was.
 */
export const showsAsFinished = (event: Pick<Event, 'cancelled' | 'period'>) =>
  !event.cancelled && isFinished(event.period, new Date())
