import { Button, Codicon, EmptyState } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

import { backendFor } from './backend.ts'
import type { Backend, Rest } from './backend.ts'
import { useMemoryLocation } from './location.ts'
import type { Go, MemoryLocation } from './location.ts'
import { ConclusionsPage } from './conclusions-page.tsx'
import { DreamsPage } from './dreams-page.tsx'
import { PageTabs, TAB_LABELS } from './page-tabs.tsx'
import { ScopeBar } from './scope-bar.tsx'
import { useScope } from './scope.ts'
import type { Scope } from './scope.ts'
import { SessionsPage } from './sessions-page.tsx'

/** The page's one dependency: the Webapp's fetch for the plugin's backend. */
export interface MemoryPageProps {
  readonly rest: Rest
}

interface TabBodyProps {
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

function TabBody({ backend, scope, location, go }: TabBodyProps): ReactNode {
  if (scope.error !== undefined) {
    return (
      <p role="alert" className="honcho-browser-status">
        {scope.error}
      </p>
    )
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

/**
 * The Memory page: a top bar of tabs and scope pickers over the selected tab, edge to edge.
 * Every pick lives in the URL, and each view's data stays cached until the refresh button.
 * @param props - The Webapp's fetch for the plugin's backend.
 * @returns The page.
 */
export function MemoryPage({ rest }: MemoryPageProps): ReactNode {
  const backend = backendFor(rest)
  const [location, go] = useMemoryLocation()
  const scope = useScope(backend, location, go)
  return (
    <section aria-label="Memory" className="honcho-browser" data-page-surface="">
      <header className="honcho-browser-header">
        <PageTabs
          value={location.tab}
          onChange={(tab) => {
            go({ ...location, tab })
          }}
        />
        <div className="honcho-browser-actions">
          <ScopeBar {...scope.bar} />
          <Button
            variant="ghost"
            size="sm"
            aria-label="Refresh"
            title="Refresh"
            onClick={backend.store.refresh}
          >
            <Codicon name="refresh" aria-hidden="true" />
          </Button>
        </div>
      </header>
      <section
        role="tabpanel"
        aria-label={TAB_LABELS[location.tab]}
        className="honcho-browser-body"
      >
        <TabBody backend={backend} scope={scope} location={location} go={go} />
      </section>
    </section>
  )
}
