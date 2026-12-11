import { Button, EmptyState, Skeleton } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

import type { SessionRow } from './api.ts'
import type { Backend } from './backend.ts'
import type { HistoryMode, SessionsView } from './location.ts'
import { usePages, useResource } from './request.ts'
import type { PagedList } from './request.ts'
import { SessionDetailView } from './session-detail.tsx'
import { SessionFilters } from './session-filters.tsx'

/** The Sessions page's scope, view, and what changing the view does. */
export interface SessionsPageProps {
  readonly backend: Backend
  /** The picked workspace's key and peer, or undefined until they are known. */
  readonly workspace: string | undefined
  readonly peer: string | undefined
  readonly view: SessionsView
  readonly change: (view: SessionsView, mode?: HistoryMode) => void
}

const PLACEHOLDER_ROWS = 8
const START = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

function query(params: Readonly<Record<string, string | undefined>>): string {
  const set = Object.entries(params).flatMap(([name, value]) =>
    value === undefined || value === '' ? [] : [[name, value]],
  )
  return new URLSearchParams(set).toString()
}

function Placeholders(): ReactNode {
  return Array.from({ length: PLACEHOLDER_ROWS }, (_, index) => (
    <li key={index} aria-hidden="true" className="honcho-browser-row">
      <Skeleton className="honcho-browser-skeleton-title" />
      <Skeleton className="honcho-browser-skeleton-meta" />
    </li>
  ))
}

interface RowsProps {
  readonly sessions: readonly SessionRow[] | undefined
  readonly selected: string | undefined
  readonly pick: (session: string) => void
}

function Rows({ sessions, selected, pick }: RowsProps): ReactNode {
  if (sessions === undefined) return <Placeholders />
  return sessions.map((session) => (
    <li key={session.id}>
      <button
        type="button"
        className="honcho-browser-row"
        aria-current={session.id === selected || undefined}
        data-session={session.id}
        onClick={() => {
          pick(session.id)
        }}
      >
        <span className="honcho-browser-row-title">
          {START.format(new Date(session.createdAt))}
        </span>
        <span className="honcho-browser-row-meta">{session.id}</span>
      </button>
    </li>
  ))
}

function filtered(view: SessionsView): boolean {
  return Boolean(view.scope ?? view.from ?? view.to ?? view.q)
}

interface SessionListProps {
  readonly list: PagedList<SessionRow>
  readonly view: SessionsView
  readonly change: (view: SessionsView, mode?: HistoryMode) => void
}

function SessionList({ list, view, change }: SessionListProps): ReactNode {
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
        <Rows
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

function sessionsPath(
  workspace: string | undefined,
  peer: string | undefined,
  view: SessionsView,
): string {
  if (workspace === undefined || peer === undefined) return ''
  const { scope, from, to, q } = view
  const range = { from: dayStart(from), before: dayStart(to, 1) }
  return `/sessions?${query({ workspace, peer, scope, ...range, q })}`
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
  const list = usePages(backend.store, backend.sessions, sessionsPath(workspace, peer, view))
  return (
    <div className="honcho-browser-split">
      <aside className="honcho-browser-sidebar">
        <SessionFilters
          view={view}
          scopes={scopes !== undefined && 'data' in scopes ? scopes.data : []}
          change={change}
        />
        <SessionList list={list} view={view} change={change} />
      </aside>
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
