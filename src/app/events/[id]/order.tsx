import { useLocalSearchParams } from 'expo-router'

import { ItemOrderScreen } from '@/features/events'

export default function ItemOrderRoute() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <ItemOrderScreen eventId={Number(id)} />
}
