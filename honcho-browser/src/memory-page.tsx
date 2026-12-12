import { Button, Codicon } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

import { backendFor } from './backend.ts'
import type { Rest } from './backend.ts'
import { useMemoryLocation } from './location.ts'
import { PageTabs, TAB_LABELS } from './page-tabs.tsx'
import { ScopeBar } from './scope-bar.tsx'
import { useScope } from './scope.ts'
import { TabBody } from './tab-body.tsx'

/** The page's one dependency: the Webapp's fetch for the plugin's backend. */
export interface MemoryPageProps {
  readonly rest: Rest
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
  const state = useScope(backend, location, go)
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
          <ScopeBar {...state.bar} />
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
        <TabBody backend={backend} state={state} location={location} go={go} />
      </section>
    </section>
  )
}
