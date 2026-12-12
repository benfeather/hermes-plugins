import { SidebarLayout } from '@hermes-plugins/ui'
import type { ReactNode } from 'react'

import type { Backend } from './backend.ts'
import { DreamPane } from './dream-detail.tsx'
import { DreamFilters } from './dream-filters.tsx'
import { DreamList } from './dream-rows.tsx'
import type { DreamsView, HistoryMode, Scope } from './location.ts'
import { dayRange, query } from './paths.ts'
import { usePages } from './request.ts'

/** The Dreams page's scope, view, and what changing the view does. */
export interface DreamsPageProps {
  readonly backend: Backend
  /** The picked workspace and peer, or undefined until both are known. */
  readonly scope: Scope | undefined
  readonly view: DreamsView
  readonly change: (view: DreamsView, mode?: HistoryMode) => void
  /** Opens a conclusion on the Conclusions tab. */
  readonly openConclusion: (conclusion: string) => void
}

function dreamsPath({ workspace, peer }: Scope, view: DreamsView, epoch: string): string {
  const { direction, type, from, to, q } = view
  const params = { workspace, peer, direction, type, ...dayRange(from, to), q, epoch }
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
  scope,
  view,
  change,
  openConclusion,
}: DreamsPageProps): ReactNode {
  const path = scope === undefined ? '' : dreamsPath(scope, view, backend.store.epoch())
  const list = usePages(backend.store, backend.dreams, path)
  return (
    <SidebarLayout
      sidebar="Dreams sidebar"
      detail="Dream run"
      closeDetail={
        view.dream === undefined
          ? undefined
          : () => {
              change({ ...view, dream: undefined })
            }
      }
      header={<DreamFilters view={view} peer={scope?.peer} change={change} />}
    >
      <DreamList list={list} view={view} change={change} />
      <DreamPane
        backend={backend}
        workspace={scope?.workspace}
        dream={view.dream}
        pick={(dream) => {
          change({ ...view, dream })
        }}
        openConclusion={openConclusion}
      />
    </SidebarLayout>
  )
}
