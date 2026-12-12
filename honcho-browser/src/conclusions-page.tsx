import type { ReactNode } from 'react'

import type { SessionRow } from './api.ts'
import type { Backend } from './backend.ts'
import { ConclusionPane } from './conclusion-detail.tsx'
import { ConclusionFilters } from './conclusion-filters.tsx'
import { ConclusionList } from './conclusion-rows.tsx'
import type { ConclusionsView, HistoryMode } from './location.ts'
import { dayRange, query, searchParams } from './paths.ts'
import { usePages } from './request.ts'
import { Split } from './split.tsx'

/** The Conclusions page's scope, view, and what changing the view does. */
export interface ConclusionsPageProps {
  readonly backend: Backend
  /** The picked workspace's key and peer, or undefined until they are known. */
  readonly workspace: string | undefined
  readonly peer: string | undefined
  readonly view: ConclusionsView
  readonly change: (view: ConclusionsView, mode?: HistoryMode) => void
  /** Opens a session on the Sessions tab, with one of its messages highlighted. */
  readonly openSession: (session: string, message: string) => void
}

const SESSION_START = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
})

function conclusionsPath(
  workspace: string | undefined,
  peer: string | undefined,
  view: ConclusionsView,
  epoch: string,
): string {
  if (workspace === undefined || peer === undefined) return ''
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

const sessionChoice = ({ id, title, createdAt }: SessionRow): { value: string; label: string } => ({
  value: id,
  label: title ?? SESSION_START.format(new Date(createdAt)),
})

/**
 * The Conclusions page: the filters and the peer's conclusions in a sidebar, newest first, and the
 * selected conclusion beside them.
 * @param props - The scope, the view, and what changing the view does.
 * @returns The page.
 */
export function ConclusionsPage({
  backend,
  workspace,
  peer,
  view,
  change,
  openSession,
}: ConclusionsPageProps): ReactNode {
  const { store } = backend
  // The session picker's choices: every session of the peer, from the Sessions page's own list
  const sessionsPath =
    workspace === undefined || peer === undefined ? '' : `/sessions?${query({ workspace, peer })}`
  const sessions = usePages(store, backend.sessions, sessionsPath, true)
  const path = conclusionsPath(workspace, peer, view, store.epoch())
  const list = usePages(store, backend.conclusions, path)
  return (
    <Split sidebar="Conclusions sidebar" detail="Conclusion">
      <>
        <ConclusionFilters
          view={view}
          peer={peer}
          sessions={(sessions.items ?? []).map((session) => sessionChoice(session))}
          change={change}
        />
        <ConclusionList list={list} view={view} change={change} />
      </>
      <ConclusionPane
        backend={backend}
        workspace={workspace}
        conclusion={view.conclusion}
        pick={(conclusion) => {
          change({ ...view, conclusion })
        }}
        openSession={openSession}
      />
    </Split>
  )
}
