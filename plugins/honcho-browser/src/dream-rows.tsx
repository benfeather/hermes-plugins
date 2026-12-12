import type { ReactNode } from 'react'

import type { DreamRow } from './api.ts'
import { DATE_TIME } from './dates.ts'
import { panelFiltered, typeLabel } from './dream-filters.tsx'
import type { DreamsView, HistoryMode } from './location.ts'
import { PickedRows } from './picked-rows.tsx'
import type { PagedList } from './request.ts'

/** The Dreams sidebar's list, its view, and what changing the view does. */
export interface DreamListProps {
  readonly list: PagedList<DreamRow>
  readonly view: DreamsView
  readonly change: (view: DreamsView, mode?: HistoryMode) => void
}

/**
 * The Dreams sidebar's list of the peer's dream runs, picking one into the view.
 * @param props - The list, the view, and what changing the view does.
 * @returns The list.
 */
export function DreamList({ list, view, change }: DreamListProps): ReactNode {
  return (
    <PickedRows
      label="Dream runs"
      kind="dream"
      list={list}
      filtered={panelFiltered(view) || Boolean(view.q)}
      empty={{ filtered: 'No dream runs match these filters', unfiltered: 'No dream runs yet' }}
      selected={view.dream}
      pick={(dream) => {
        change({ ...view, dream })
      }}
      row={(dream) => ({
        badge: <span className="honcho-browser-badge">{typeLabel(dream.type ?? 'dream')}</span>,
        peers: `${dream.observer} → ${dream.observed}`,
        date: DATE_TIME.format(new Date(dream.startedAt)),
        body: (
          <span className="honcho-browser-row-meta">
            {dream.created} created · {dream.removed} removed
            {dream.status === 'completed' ? '' : ` · ${dream.status}`}
          </span>
        ),
      })}
    />
  )
}
