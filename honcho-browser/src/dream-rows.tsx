import type { ReactNode } from 'react'

import type { DreamRow } from './api.ts'
import { panelFiltered, typeLabel } from './dream-filters.tsx'
import type { DreamsView, HistoryMode } from './location.ts'
import type { PagedList } from './request.ts'
import { RowList } from './row-list.tsx'

const STARTED = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

/** The runs to show as rows, the selected one, and what picking one does. */
interface DreamRowsProps {
  readonly dreams: readonly DreamRow[]
  readonly selected: string | undefined
  readonly pick: (dream: string) => void
}

/**
 * The runs as rows: each one's type, whose view of whom it changed, its start, and the counts of
 * the conclusions it created and removed.
 * @param props - The runs, the selected one, and what picking one does.
 * @returns The rows.
 */
function DreamRows({ dreams, selected, pick }: DreamRowsProps): ReactNode {
  return dreams.map((dream) => (
    <li key={dream.id}>
      <button
        type="button"
        className="honcho-browser-row"
        aria-current={dream.id === selected || undefined}
        data-dream={dream.id}
        onClick={() => {
          pick(dream.id)
        }}
      >
        <span className="honcho-browser-row-head">
          <span className="honcho-browser-badge">{typeLabel(dream.type ?? 'dream')}</span>
          <span className="honcho-browser-row-meta">
            {dream.observer} → {dream.observed}
          </span>
          <span className="honcho-browser-row-date">
            {STARTED.format(new Date(dream.startedAt))}
          </span>
        </span>
        <span className="honcho-browser-row-meta">
          {dream.created} created · {dream.removed} removed
          {dream.status === 'completed' ? '' : ` · ${dream.status}`}
        </span>
      </button>
    </li>
  ))
}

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
    <RowList
      label="Dream runs"
      list={list}
      filtered={panelFiltered(view) || Boolean(view.q)}
      empty={{ filtered: 'No dream runs match these filters', unfiltered: 'No dream runs yet' }}
    >
      {list.items === undefined ? undefined : (
        <DreamRows
          dreams={list.items}
          selected={view.dream}
          pick={(dream) => {
            change({ ...view, dream })
          }}
        />
      )}
    </RowList>
  )
}
