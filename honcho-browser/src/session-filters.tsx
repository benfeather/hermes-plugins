import type { ReactNode } from 'react'

import { DateRange, FilterBar, ScopeFilter } from './filter-bar.tsx'
import type { HistoryMode, SessionsView } from './location.ts'

/** The Sessions sidebar's filters, the scopes to offer, and what changing one does. */
export interface SessionFiltersProps {
  readonly view: SessionsView
  readonly scopes: readonly string[]
  readonly change: (view: SessionsView, mode?: HistoryMode) => void
}

type Filter = 'scope' | 'from' | 'to' | 'q'

/**
 * The filters above the Sessions sidebar: a search for text in a session's Hermes title or its
 * summaries, and a toggle for a panel holding the scope and a date range.
 * @param props - The view, the scopes to offer, and what changing a filter does.
 * @returns The filters.
 */
export function SessionFilters({ view, scopes, change }: SessionFiltersProps): ReactNode {
  const set = (name: Filter, value: string): void => {
    change({ ...view, [name]: value || undefined }, 'replace')
  }
  return (
    <FilterBar
      label="Session filters"
      searchLabel="Search sessions"
      placeholder="Title or summary contains…"
      q={view.q}
      search={(q) => {
        set('q', q)
      }}
      active={Boolean(view.scope ?? view.from ?? view.to)}
    >
      <ScopeFilter
        scope={view.scope}
        scopes={scopes}
        pick={(scope) => {
          set('scope', scope ?? '')
        }}
      />
      <DateRange from={view.from} to={view.to} set={set} />
    </FilterBar>
  )
}
