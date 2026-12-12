import type { ReactNode } from 'react'

import type { ConclusionRow } from './api.ts'
import { panelFiltered } from './conclusion-filters.tsx'
import type { ConclusionsView, HistoryMode } from './location.ts'
import type { PagedList } from './request.ts'
import { RowList } from './row-list.tsx'

const MADE = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

/** The conclusions to show as rows, the selected one, and what picking one does. */
export interface ConclusionRowsProps {
  readonly conclusions: readonly ConclusionRow[]
  readonly selected: string | undefined
  readonly pick: (conclusion: string) => void
}

/**
 * The conclusions as rows: each one's level, who made it about whom, its date, and its content
 * cut to two lines.
 * @param props - The conclusions, the selected one, and what picking one does.
 * @returns The rows.
 */
export function ConclusionRows({ conclusions, selected, pick }: ConclusionRowsProps): ReactNode {
  return conclusions.map((conclusion) => (
    <li key={conclusion.id}>
      <button
        type="button"
        className="honcho-browser-row"
        aria-current={conclusion.id === selected || undefined}
        data-conclusion={conclusion.id}
        onClick={() => {
          pick(conclusion.id)
        }}
      >
        <span className="honcho-browser-row-head">
          <span className="honcho-browser-badge" data-level={conclusion.level}>
            {conclusion.level}
          </span>
          <span className="honcho-browser-row-meta">
            {conclusion.observer} → {conclusion.observed}
          </span>
          <span className="honcho-browser-row-date">
            {MADE.format(new Date(conclusion.createdAt))}
          </span>
        </span>
        <span className="honcho-browser-row-content">{conclusion.content}</span>
      </button>
    </li>
  ))
}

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
    <RowList
      label="Conclusions"
      list={list}
      filtered={panelFiltered(view) || Boolean(view.q)}
      empty={{
        filtered: 'No conclusions match these filters',
        unfiltered: 'No conclusions yet',
      }}
    >
      {list.items === undefined ? undefined : (
        <ConclusionRows
          conclusions={list.items}
          selected={view.conclusion}
          pick={(conclusion) => {
            change({ ...view, conclusion })
          }}
        />
      )}
    </RowList>
  )
}
