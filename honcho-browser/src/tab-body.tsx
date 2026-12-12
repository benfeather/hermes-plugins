import { EmptyState } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

import type { Backend } from './backend.ts'
import { ConclusionsPage } from './conclusions-page.tsx'
import { DreamsPage } from './dreams-page.tsx'
import type { Go, MemoryLocation } from './location.ts'
import { TAB_LABELS } from './page-tabs.tsx'
import { ProfilePage } from './profile-page.tsx'
import { SessionsPage } from './sessions-page.tsx'

/** The selected tab's dependencies: the backend, the scope, and the page's location. */
export interface TabBodyProps {
  readonly backend: Backend
  /** The picked workspace and peer, or the message of the error that stopped picking them. */
  readonly scope: {
    readonly workspace: string | undefined
    readonly peer: string | undefined
    readonly error: string | undefined
  }
  readonly location: MemoryLocation
  readonly go: Go
}

// The Dreams tab, its links opening a conclusion on the Conclusions tab
function DreamsTab({ backend, scope, location, go }: TabBodyProps): ReactNode {
  return (
    <DreamsPage
      backend={backend}
      workspace={scope.workspace}
      peer={scope.peer}
      view={location.dreams}
      change={(dreams, mode) => {
        go({ ...location, workspace: scope.workspace, peer: scope.peer, dreams }, mode)
      }}
      openConclusion={(conclusion) => {
        go({
          ...location,
          workspace: scope.workspace,
          peer: scope.peer,
          tab: 'conclusions',
          conclusions: { conclusion },
        })
      }}
    />
  )
}

/**
 * The selected tab's page, wired to the location: each page's view and links change it.
 * @param props - The backend, the scope, and the location.
 * @returns The tab's page, or the scope's error.
 */
export function TabBody({ backend, scope, location, go }: TabBodyProps): ReactNode {
  if (scope.error !== undefined) {
    return (
      <p role="alert" className="honcho-browser-status">
        {scope.error}
      </p>
    )
  }
  if (location.tab === 'profile') {
    return <ProfilePage backend={backend} workspace={scope.workspace} peer={scope.peer} />
  }
  if (location.tab === 'sessions') {
    return (
      <SessionsPage
        backend={backend}
        workspace={scope.workspace}
        peer={scope.peer}
        view={location.sessions}
        change={(sessions, mode) => {
          go({ ...location, workspace: scope.workspace, peer: scope.peer, sessions }, mode)
        }}
      />
    )
  }
  if (location.tab === 'conclusions') {
    return (
      <ConclusionsPage
        backend={backend}
        workspace={scope.workspace}
        peer={scope.peer}
        view={location.conclusions}
        change={(conclusions, mode) => {
          go({ ...location, workspace: scope.workspace, peer: scope.peer, conclusions }, mode)
        }}
        openSession={(session, message) => {
          go({
            ...location,
            workspace: scope.workspace,
            peer: scope.peer,
            tab: 'sessions',
            sessions: { session, message },
          })
        }}
      />
    )
  }
  if (location.tab === 'dreams') {
    return <DreamsTab backend={backend} scope={scope} location={location} go={go} />
  }
  return (
    <EmptyState title="Coming soon" description={`${TAB_LABELS[location.tab]} is not built yet.`} />
  )
}
