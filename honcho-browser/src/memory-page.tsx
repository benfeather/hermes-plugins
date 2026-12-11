import { EmptyState } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

import { useMemoryLocation } from './location.ts'
import type { Tab } from './location.ts'
import { PageTabs, TAB_LABELS } from './page-tabs.tsx'
import { ScopeBar } from './scope-bar.tsx'
import { useScope } from './scope.ts'

/** The page's one dependency: the Webapp's fetch for the plugin's backend. */
export interface MemoryPageProps {
  readonly rest: (path: string) => Promise<unknown>
}

function TabBody({
  tab,
  error,
}: {
  readonly tab: Tab
  readonly error: string | undefined
}): ReactNode {
  if (error !== undefined) {
    return (
      <p role="alert" className="honcho-browser-status">
        {error}
      </p>
    )
  }
  if (tab === 'sessions') return undefined
  return <EmptyState title="Coming soon" description={`${TAB_LABELS[tab]} is not built yet.`} />
}

/**
 * The Memory page: the native page title, the scope bar and the tab bar over the selected tab.
 * Every pick lives in the URL.
 * @param props - The Webapp's fetch for the plugin's backend.
 * @returns The page.
 */
export function MemoryPage({ rest }: MemoryPageProps): ReactNode {
  const [location, go] = useMemoryLocation()
  const scope = useScope(rest, location, go)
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
          <TabBody tab={location.tab} error={scope.error} />
        </section>
      </div>
    </section>
  )
}
