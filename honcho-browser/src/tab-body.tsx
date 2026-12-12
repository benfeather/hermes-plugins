import type { ReactNode } from 'react'

import type { Backend } from './backend.ts'
import { ConclusionsPage } from './conclusions-page.tsx'
import { DreamsPage } from './dreams-page.tsx'
import type { Go, MemoryLocation } from './location.ts'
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

// The Search tab, its rows opening their message on the Sessions tab
function SearchTab({
  backend,
  scope,
  location,
  go,
  openSession,
}: TabBodyProps & { readonly openSession: (session: string, message: string) => void }): ReactNode {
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
    return <ProfilePage backend={backend} workspace={workspace} peer={peer} />
  }
  if (location.tab === 'sessions') {
    return (
      <SessionsPage
        backend={backend}
        workspace={workspace}
        peer={peer}
        view={location.sessions}
        change={(sessions, mode) => {
          go({ ...location, workspace, peer, sessions }, mode)
        }}
      />
    )
  }
  if (location.tab === 'conclusions') {
    return (
      <ConclusionsPage
        backend={backend}
        workspace={workspace}
        peer={peer}
        view={location.conclusions}
        change={(conclusions, mode) => {
          go({ ...location, workspace, peer, conclusions }, mode)
        }}
        openSession={openSession}
      />
    )
  }
  if (location.tab === 'dreams') {
    return <DreamsTab backend={backend} scope={scope} location={location} go={go} />
  }
  return (
    <SearchTab
      backend={backend}
      scope={scope}
      location={location}
      go={go}
      openSession={openSession}
    />
  )
}
