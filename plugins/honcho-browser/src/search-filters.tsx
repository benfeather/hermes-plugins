import { DateRange, FilterBar, Picker } from '@hermes-plugins/ui'
import type { Choice } from '@hermes-plugins/ui'
import type { ReactNode } from 'react'

import { FILTERS_OPEN, ScopeFilter } from './filter-pickers.tsx'
import type { SearchView } from './location.ts'

const LIMITS = ['10', '25', '50', '100'] as const
/** The result count a search asks for when none is picked. */
export const DEFAULT_LIMIT = '25'

/** The Search page's query and filters, the choices to offer, and what changing them does. */
export interface SearchFiltersProps {
  readonly view: SearchView
  /** The peer's sessions and the workspace's scopes, as the pickers offer them. */
  readonly sessions: readonly Choice[]
  readonly scopes: readonly string[]
  /** Changes the text in the search box, which searches nothing. */
  readonly type: (q: string) => void
  /** Changes a filter, which takes effect on the next search. */
  readonly filter: (view: SearchView) => void
  /** Submits the query in the box. */
  readonly submit: () => void
}

type Filter = 'session' | 'scope' | 'from' | 'to' | 'limit'

/**
 * The Search page's query box, which searches on Enter, and a toggle for a panel holding the
 * session, the scope, a date range and the result count.
 * @param props - The view, the choices, and what typing, filtering and submitting do.
 * @returns The filters.
 */
export function SearchFilters({
  view,
  sessions,
  scopes,
  type,
  filter,
  submit,
}: SearchFiltersProps): ReactNode {
  const set = (name: Filter, value: string): void => {
    filter({ ...view, [name]: value || undefined })
  }
  return (
    <FilterBar
      label="Search filters"
      search={{
        label: 'Search messages',
        placeholder: 'Search messages, then press Enter…',
        value: view.q,
        onChange: type,
        onSubmit: submit,
      }}
      active={Boolean(view.session ?? view.scope ?? view.from ?? view.to ?? view.limit)}
      panelKey={FILTERS_OPEN}
    >
      <Picker
        label="Session"
        value={view.session}
        unsetLabel="All sessions"
        choices={sessions}
        onChange={(session) => {
          set('session', session ?? '')
        }}
      />
      <ScopeFilter
        scope={view.scope}
        scopes={scopes}
        pick={(scope) => {
          set('scope', scope ?? '')
        }}
      />
      <DateRange from={view.from} to={view.to} onChange={set} />
      <Picker
        label="Results"
        value={view.limit ?? DEFAULT_LIMIT}
        choices={LIMITS.map((limit) => ({ value: limit, label: limit }))}
        onChange={(limit) => {
          set('limit', limit === DEFAULT_LIMIT ? '' : limit)
        }}
      />
    </FilterBar>
  )
}
