import { Notice } from '@/shared/components/ui'

/**
 * D-Cancelado's notice: the Event will not happen and, where there is a schedule to see, that it
 * stays only to consult, frozen (stories 48 and 57).
 */
export function CancelledNotice({ hasSchedule }: { hasSchedule: boolean }) {
  return (
    <Notice
      icon="block"
      alert={false}
      message={
        hasSchedule
          ? 'Este Event não vai mais acontecer. A programação fica aqui para consulta e não muda enquanto estiver cancelado.'
          : 'Este Event não vai mais acontecer.'
      }
    />
  )
}
