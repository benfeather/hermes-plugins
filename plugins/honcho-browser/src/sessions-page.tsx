import { EmptyState } from '@hermes/plugin-sdk'
import { SidebarLayout } from '@hermes-plugins/ui'
import type { ReactNode } from 'react'

import type { Backend } from './backend.ts'
import type { HistoryMode, Scope, SessionsView } from './location.ts'
import { dayRange, query, searchParams } from './paths.ts'
import { usePages, useResource } from './request.ts'
import { SessionDetailView } from './session-detail.tsx'
import { SessionFilters } from './session-filters.tsx'
import { SessionList } from './session-rows.tsx'

/** The Sessions page's scope, view, and what changing the view does. */
export interface SessionsPageProps {
  readonly backend: Backend
  /** The picked workspace and peer, or undefined until both are known. */
  readonly scope: Scope | undefined
  readonly view: SessionsView
  readonly change: (view: SessionsView, mode?: HistoryMode) => void
}

function sessionsPath({ workspace, peer }: Scope, view: SessionsView, epoch: string): string {
  const { scope, from, to, q } = view
  const params = { workspace, peer, scope, ...dayRange(from, to), ...searchParams(q, epoch) }
  return `/sessions?${query(params)}`
}

/**
 * The Sessions page: the filters and the peer's sessions in a sidebar, newest first, and the
 * selected session beside them.
 * @param props - The scope, the view, and what changing the view does.
 * @returns The page.
 */
export function SessionsPage({ backend, scope, view, change }: SessionsPageProps): ReactNode {
  const workspace = scope?.workspace
  const scopes = useResource(
    backend.store,
    backend.scopes,
    workspace === undefined ? '' : `/scopes?${query({ workspace })}`,
  )
  const path = scope === undefined ? '' : sessionsPath(scope, view, backend.store.epoch())
  const list = usePages(backend.store, backend.sessions, path)
  return (
    <SidebarLayout
      sidebar="Sessions sidebar"
      detail="Session"
      closeDetail={
        view.session === undefined
          ? undefined
          : () => {
              change({ ...view, session: undefined, message: undefined })
            }
      }
      header={
        <SessionFilters
          view={view}
          scopes={scopes !== undefined && 'data' in scopes ? scopes.data : []}
          change={change}
        />
      }
    >
      <SessionList
        backend={backend}
        workspace={workspace}
        list={list}
        view={view}
        change={change}
      />
      {view.session === undefined || workspace === undefined ? (
        <EmptyState title="No session selected" description="Pick a session to read it." />
      ) : (
        <SessionDetailView
          backend={backend}
          workspace={workspace}
          session={view.session}
          title={list.items?.find(({ id }) => id === view.session)?.title}
          message={view.message}
        />
      )}
    </SidebarLayout>
  )
}
