import { EmptyState } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

import type { Backend } from './backend.ts'
import type { Go, MemoryLocation } from './location.ts'
import { ConclusionsPage } from './conclusions-page.tsx'
import { TAB_LABELS } from './page-tabs.tsx'
import { ProfilePage } from './profile-page.tsx'
import type { Scope } from './scope.ts'
import { SearchPage } from './search-page.tsx'
import { SessionsPage } from './sessions-page.tsx'

/** The page's backend, its scope, where it is, and how to go elsewhere. */
export interface TabBodyProps {
  readonly backend: Backend
  readonly scope: Scope
  readonly location: MemoryLocation
  readonly go: Go
}

/**
 * The selected tab's page, or the scope's error while the scope cannot be read.
 * @param props - The backend, the scope, the location and how to go elsewhere.
 * @returns The tab's page.
 */
export function TabBody({ backend, scope, location, go }: TabBodyProps): ReactNode {
  if (scope.error !== undefined) {
    return (
      <p role="alert" className="honcho-browser-status">
        {scope.error}
      </p>
    )
  }
  const { workspace, peer } = scope
  const openSession = (session: string, message: string): void => {
    go({ ...location, workspace, peer, tab: 'sessions', sessions: { session, message } })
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
        openSession={openSession}
      />
    )
  }
  if (location.tab === 'search') {
    return (
      <SearchPage
        backend={backend}
        workspace={scope.workspace}
        peer={scope.peer}
        view={location.search}
        change={(search, mode) => {
          go({ ...location, workspace: scope.workspace, peer: scope.peer, search }, mode)
        }}
        openSession={openSession}
      />
    )
  }
  return (
    <EmptyState title="Coming soon" description={`${TAB_LABELS[location.tab]} is not built yet.`} />
  )
}
