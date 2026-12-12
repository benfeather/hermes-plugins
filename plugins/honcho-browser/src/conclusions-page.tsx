import { SidebarLayout } from '@hermes-plugins/ui'
import type { ReactNode } from 'react'

import type { Backend } from './backend.ts'
import { ConclusionPane } from './conclusion-detail.tsx'
import { ConclusionFilters } from './conclusion-filters.tsx'
import { ConclusionList } from './conclusion-rows.tsx'
import type { ConclusionsView, HistoryMode, Scope } from './location.ts'
import { dayRange, query, searchParams } from './paths.ts'
import { usePages } from './request.ts'
import { sessionChoice } from './session-choice.ts'

/** The Conclusions page's scope, view, and what changing the view does. */
export interface ConclusionsPageProps {
  readonly backend: Backend
  /** The picked workspace and peer, or undefined until both are known. */
  readonly scope: Scope | undefined
  readonly view: ConclusionsView
  readonly change: (view: ConclusionsView, mode?: HistoryMode) => void
  /** Opens a session on the Sessions tab, with one of its messages highlighted. */
  readonly openSession: (session: string, message: string) => void
}

function conclusionsPath({ workspace, peer }: Scope, view: ConclusionsView, epoch: string): string {
  const { direction, level, session, from, to, q } = view
  const params = {
    workspace,
    peer,
    direction,
    level,
    session,
    ...dayRange(from, to),
    ...searchParams(q, epoch),
  }
  return `/conclusions?${query(params)}`
}

/**
 * The Conclusions page: the filters and the peer's conclusions in a sidebar, newest first, and the
 * selected conclusion beside them.
 * @param props - The scope, the view, and what changing the view does.
 * @returns The page.
 */
export function ConclusionsPage({
  backend,
  scope,
  view,
  change,
  openSession,
}: ConclusionsPageProps): ReactNode {
  const { store } = backend
  const sessionsPath = scope === undefined ? '' : `/sessions?${query({ ...scope })}`
  const sessions = usePages(store, backend.sessions, sessionsPath, true)
  const path = scope === undefined ? '' : conclusionsPath(scope, view, store.epoch())
  const list = usePages(store, backend.conclusions, path)
  return (
    <SidebarLayout
      sidebar="Conclusions sidebar"
      detail="Conclusion"
      closeDetail={
        view.conclusion === undefined
          ? undefined
          : () => {
              change({ ...view, conclusion: undefined })
            }
      }
      header={
        <ConclusionFilters
          view={view}
          peer={scope?.peer}
          sessions={(sessions.items ?? []).map((session) => sessionChoice(session))}
          change={change}
        />
      }
    >
      <ConclusionList list={list} view={view} change={change} />
      <ConclusionPane
        backend={backend}
        workspace={scope?.workspace}
        conclusion={view.conclusion}
        pick={(conclusion) => {
          change({ ...view, conclusion })
        }}
        openSession={openSession}
      />
    </SidebarLayout>
  )
}
