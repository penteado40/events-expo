import { refreshSessionUser } from '@/features/auth'
import { EventsHome, GroupEventsNote } from '@/features/events'
import { GroupHome } from '@/features/groups'

/** Início: the current Group (or none yet) around its list of Events. */
export default function HomeScreen() {
  return (
    // "Atualizar" also re-reads the User, so a role just given comes with the Group.
    <GroupHome
      onRefresh={refreshSessionUser}
      withGroupNote={(group, render) => (
        <GroupEventsNote groupId={group.id} role={group.role}>
          {render}
        </GroupEventsNote>
      )}
    >
      {({ group, switcher, refresh }) => (
        <EventsHome
          groupId={group.id}
          role={group.role}
          groupSwitcher={switcher}
          onRefresh={refresh}
        />
      )}
    </GroupHome>
  )
}
