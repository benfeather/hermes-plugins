import type { ReactNode } from 'react'

import type { Backend } from './backend.ts'
import { DreamPane } from './dream-detail.tsx'
import { DreamFilters } from './dream-filters.tsx'
import { DreamList } from './dream-rows.tsx'
import type { DreamsView, HistoryMode } from './location.ts'
import { dayRange, query, searchParams } from './paths.ts'
import { usePages } from './request.ts'
import { Split } from './split.tsx'

/** The Dreams page's scope, view, and what changing the view does. */
export interface DreamsPageProps {
  readonly backend: Backend
  /** The picked workspace's key and peer, or undefined until they are known. */
  readonly workspace: string | undefined
  readonly peer: string | undefined
  readonly view: DreamsView
  readonly change: (view: DreamsView, mode?: HistoryMode) => void
  /** Opens a conclusion on the Conclusions tab. */
  readonly openConclusion: (conclusion: string) => void
}

function dreamsPath(
  workspace: string | undefined,
  peer: string | undefined,
  view: DreamsView,
  epoch: string,
): string {
  if (workspace === undefined || peer === undefined) return ''
  const { direction, type, from, to, q } = view
  // A type is matched from the backend's index of the peer's runs, which the epoch keeps
  const indexed = type === undefined ? searchParams(q, epoch) : { q, epoch }
  const params = { workspace, peer, direction, type, ...dayRange(from, to), ...indexed }
  return `/dreams?${query(params)}`
}

/**
 * The Dreams page: the filters and the peer's dream runs in a sidebar, newest first, and the
 * selected run beside them.
 * @param props - The scope, the view, and what changing the view does.
 * @returns The page.
 */
export function DreamsPage({
  backend,
  workspace,
  peer,
  view,
  change,
  openConclusion,
}: DreamsPageProps): ReactNode {
  const path = dreamsPath(workspace, peer, view, backend.store.epoch())
  const list = usePages(backend.store, backend.dreams, path)
  return (
    <Split sidebar="Dreams sidebar" detail="Dream run">
      <>
        <DreamFilters view={view} peer={peer} change={change} />
        <DreamList list={list} view={view} change={change} />
      </>
      <DreamPane
        backend={backend}
        workspace={workspace}
        dream={view.dream}
        pick={(dream) => {
          change({ ...view, dream })
        }}
        openConclusion={openConclusion}
      />
    </Split>
  )
}
