import type { ReactNode } from 'react'

import type { ConclusionRow } from './api.ts'
import { panelFiltered } from './conclusion-filters.tsx'
import { DATE } from './dates.ts'
import type { ConclusionsView, HistoryMode } from './location.ts'
import { PickedRows } from './picked-rows.tsx'
import type { PagedList } from './request.ts'

/** The Conclusions sidebar's list, its view, and what changing the view does. */
export interface ConclusionListProps {
  readonly list: PagedList<ConclusionRow>
  readonly view: ConclusionsView
  readonly change: (view: ConclusionsView, mode?: HistoryMode) => void
}

/**
 * The Conclusions sidebar's list of the peer's conclusions, picking one into the view.
 * @param props - The list, the view, and what changing the view does.
 * @returns The list.
 */
export function ConclusionList({ list, view, change }: ConclusionListProps): ReactNode {
  return (
    <PickedRows
      label="Conclusions"
      kind="conclusion"
      list={list}
      filtered={panelFiltered(view) || Boolean(view.q)}
      empty={{
        filtered: 'No conclusions match these filters',
        unfiltered: 'No conclusions yet',
      }}
      selected={view.conclusion}
      pick={(conclusion) => {
        change({ ...view, conclusion })
      }}
      row={(conclusion) => ({
        badge: (
          <span className="honcho-browser-badge" data-level={conclusion.level}>
            {conclusion.level}
          </span>
        ),
        peers: `${conclusion.observer} → ${conclusion.observed}`,
        date: DATE.format(new Date(conclusion.createdAt)),
        body: <span className="honcho-browser-row-content">{conclusion.content}</span>,
      })}
    />
  )
}
