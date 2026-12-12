import type { ReactNode } from 'react'

import type { Backend } from './backend.ts'
import { ConclusionsPage } from './conclusions-page.tsx'
import { DreamsPage } from './dreams-page.tsx'
import type { Go, MemoryLocation } from './location.ts'
import { ProfilePage } from './profile-page.tsx'
import type { ScopeState } from './scope.ts'
import { SearchPage } from './search-page.tsx'
import { SessionsPage } from './sessions-page.tsx'

// From the scope bar rather than the scope, so a link keeps the workspace before its peer is known
const pinned = ({ bar }: ScopeState): Pick<MemoryLocation, 'workspace' | 'peer'> => ({
  workspace: bar.workspace,
  peer: bar.peer,
})

/** The page's backend, its scope, where it is, and how to go elsewhere. */
export interface TabBodyProps {
  readonly backend: Backend
  readonly state: ScopeState
  readonly location: MemoryLocation
  readonly go: Go
}

function DreamsTab({ backend, state, location, go }: TabBodyProps): ReactNode {
  return (
    <DreamsPage
      backend={backend}
      scope={state.scope}
      view={location.dreams}
      change={(dreams, mode) => {
        go({ ...location, ...pinned(state), dreams }, mode)
      }}
      openConclusion={(conclusion) => {
        go({
          ...location,
          ...pinned(state),
          tab: 'conclusions',
          conclusions: { conclusion },
        })
      }}
    />
  )
}

function SearchTab({
  backend,
  state,
  location,
  go,
  openSession,
}: TabBodyProps & { readonly openSession: (session: string, message: string) => void }): ReactNode {
  return (
    <SearchPage
      backend={backend}
      scope={state.scope}
      view={location.search}
      change={(search, mode) => {
        go({ ...location, ...pinned(state), search }, mode)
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
export function TabBody({ backend, state, location, go }: TabBodyProps): ReactNode {
  if (state.error !== undefined) {
    return (
      <p role="alert" className="honcho-browser-status">
        {state.error}
      </p>
    )
  }
  const { scope } = state
  const { workspace, peer } = pinned(state)
  const openSession = (session: string, message: string): void => {
    go({ ...location, workspace, peer, tab: 'sessions', sessions: { session, message } })
  }
  if (location.tab === 'profile') {
    return <ProfilePage backend={backend} scope={scope} />
  }
  if (location.tab === 'sessions') {
    return (
      <SessionsPage
        backend={backend}
        scope={scope}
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
        scope={scope}
        view={location.conclusions}
        change={(conclusions, mode) => {
          go({ ...location, workspace, peer, conclusions }, mode)
        }}
        openSession={openSession}
      />
    )
  }
  if (location.tab === 'dreams') {
    return <DreamsTab backend={backend} state={state} location={location} go={go} />
  }
  return (
    <SearchTab
      backend={backend}
      state={state}
      location={location}
      go={go}
      openSession={openSession}
    />
  )
}
