import { Button, Codicon, EmptyState } from '@hermes/plugin-sdk'
import { useMemo } from 'react'
import type { ReactNode } from 'react'

import { createBackend } from './backend.ts'
import type { Backend, Rest } from './backend.ts'
import { useMemoryLocation } from './location.ts'
import type { MemoryLocation } from './location.ts'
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
  readonly go: (next: MemoryLocation) => void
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
        change={(sessions) => {
          go({ ...location, workspace: scope.workspace, peer: scope.peer, sessions })
        }}
      />
    )
  }
  return (
    <EmptyState title="Coming soon" description={`${TAB_LABELS[location.tab]} is not built yet.`} />
  )
}

/**
 * The Memory page: the native page title, the scope bar and the tab bar over the selected tab.
 * Every pick lives in the URL, and each view's data stays cached until the refresh button.
 * @param props - The Webapp's fetch for the plugin's backend.
 * @returns The page.
 */
export function MemoryPage({ rest }: MemoryPageProps): ReactNode {
  const backend = useMemo(() => createBackend(rest), [rest])
  const [location, go] = useMemoryLocation()
  const scope = useScope(backend, location, go)
  return (
    <section aria-label="Memory" className="honcho-browser" data-page-surface="">
      <div className="honcho-browser-stage page-stage">
        <header className="portal-page-header" data-tabs="">
          <div className="portal-page-header-block">
            <div className="portal-page-header-title">
              <h1>Memory</h1>
              <div className="portal-page-header-description">
                What Honcho remembers for your Hermes profiles, read-only.
              </div>
              <div className="portal-page-header-actions">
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
            </div>
          </div>
          <PageTabs
            value={location.tab}
            onChange={(tab) => {
              go({ ...location, tab })
            }}
          />
        </header>
        <section
          role="tabpanel"
          aria-label={TAB_LABELS[location.tab]}
          className="honcho-browser-body"
        >
          <TabBody backend={backend} scope={scope} location={location} go={go} />
        </section>
      </div>
    </section>
  )
}
