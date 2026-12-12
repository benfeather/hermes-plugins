import { Button, EmptyState } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

import type { SessionRow } from './api.ts'
import type { Backend } from './backend.ts'
import type { HistoryMode, SessionsView } from './location.ts'
import { usePages, useResource } from './request.ts'
import type { PagedList } from './request.ts'
import { SessionDetailView } from './session-detail.tsx'
import { SessionFilters } from './session-filters.tsx'
import { SessionRows } from './session-rows.tsx'

/** The Sessions page's scope, view, and what changing the view does. */
export interface SessionsPageProps {
  readonly backend: Backend
  /** The picked workspace's key and peer, or undefined until they are known. */
  readonly workspace: string | undefined
  readonly peer: string | undefined
  readonly view: SessionsView
  readonly change: (view: SessionsView, mode?: HistoryMode) => void
}

function query(params: Readonly<Record<string, string | undefined>>): string {
  const set = Object.entries(params).flatMap(([name, value]) =>
    value === undefined || value === '' ? [] : [[name, value]],
  )
  return new URLSearchParams(set).toString()
}

function filtered(view: SessionsView): boolean {
  return Boolean(view.scope ?? view.from ?? view.to ?? view.q)
}

interface SessionListProps {
  readonly backend: Backend
  readonly workspace: string | undefined
  readonly list: PagedList<SessionRow>
  readonly view: SessionsView
  readonly change: (view: SessionsView, mode?: HistoryMode) => void
}

function SessionList({ backend, workspace, list, view, change }: SessionListProps): ReactNode {
  return (
    <>
      {list.error === undefined ? undefined : (
        <p role="alert" className="honcho-browser-status">
          {list.error}
        </p>
      )}
      <ul
        aria-label="Sessions"
        aria-busy={list.loading || list.items === undefined}
        className="honcho-browser-rows"
      >
        <SessionRows
          backend={backend}
          workspace={workspace}
          sessions={list.items}
          selected={view.session}
          pick={(session) => {
            change({ ...view, session, message: undefined })
          }}
        />
      </ul>
      {list.items?.length === 0 ? (
        <EmptyState
          title={filtered(view) ? 'No sessions match these filters' : 'No sessions yet'}
        />
      ) : undefined}
      {list.loadMore === undefined ? undefined : (
        <Button
          variant="ghost"
          size="sm"
          className="honcho-browser-more"
          disabled={list.loading}
          onClick={list.loadMore}
        >
          Load more
        </Button>
      )}
    </>
  )
}

// The instant a local `YYYY-MM-DD` day starts, `offset` days on, so the date range covers the days
// the rows show, in the user's time zone
function dayStart(day: string | undefined, offset = 0): string | undefined {
  if (day === undefined) return undefined
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number)
  return new Date(year, month - 1, date + offset).toISOString()
}

// A search names the refresh epoch, so the backend gathers the summaries it searches afresh after
// each refresh, and only then
function sessionsPath(
  workspace: string | undefined,
  peer: string | undefined,
  view: SessionsView,
  epoch: string,
): string {
  if (workspace === undefined || peer === undefined) return ''
  const { scope, from, to, q } = view
  const range = { from: dayStart(from), before: dayStart(to, 1) }
  const search = (q ?? '').trim() === '' ? {} : { q, epoch }
  return `/sessions?${query({ workspace, peer, scope, ...range, ...search })}`
}

/**
 * The Sessions page: the filters and the peer's sessions in a sidebar, newest first, and the
 * selected session beside them.
 * @param props - The scope, the view, and what changing the view does.
 * @returns The page.
 */
export function SessionsPage({
  backend,
  workspace,
  peer,
  view,
  change,
}: SessionsPageProps): ReactNode {
  const scopes = useResource(
    backend.store,
    backend.scopes,
    workspace === undefined ? '' : `/scopes?${query({ workspace })}`,
  )
  const path = sessionsPath(workspace, peer, view, backend.store.epoch())
  const list = usePages(backend.store, backend.sessions, path)
  return (
    <div className="honcho-browser-split">
      {/* A nav, not an aside: the Webapp zeroes the side borders of every aside in its layout,
          which would take the divider with them */}
      <nav aria-label="Sessions sidebar" className="honcho-browser-sidebar">
        <SessionFilters
          view={view}
          scopes={scopes !== undefined && 'data' in scopes ? scopes.data : []}
          change={change}
        />
        <SessionList
          backend={backend}
          workspace={workspace}
          list={list}
          view={view}
          change={change}
        />
      </nav>
      <section aria-label="Session" className="honcho-browser-detail">
        {view.session === undefined || workspace === undefined ? (
          <EmptyState title="No session selected" description="Pick a session to read it." />
        ) : (
          <SessionDetailView
            backend={backend}
            workspace={workspace}
            session={view.session}
            message={view.message}
          />
        )}
      </section>
    </div>
  )
}
