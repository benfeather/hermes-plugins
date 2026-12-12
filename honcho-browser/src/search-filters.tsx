import type { ReactNode } from 'react'

import { DateRange, FilterBar } from './filter-bar.tsx'
import type { SearchView } from './location.ts'
import { Picker } from './scope-bar.tsx'
import type { Choice } from './scope-bar.tsx'

// A picker's "no filter" choice: Honcho's session IDs and scope names never hold a `*`
const ALL = '*'
/** The result counts the Search page offers, as Honcho's search `limit`. */
export const LIMITS = ['10', '25', '50', '100'] as const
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
  /** Changes a filter, which searches again once a query has been submitted. */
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
    filter({ ...view, [name]: value === ALL ? undefined : value || undefined })
  }
  return (
    <FilterBar
      label="Search filters"
      searchLabel="Search messages"
      placeholder="Search messages, then press Enter…"
      q={view.q}
      search={type}
      submit={submit}
      active={Boolean(view.session ?? view.scope ?? view.from ?? view.to ?? view.limit)}
    >
      <Picker
        label="Session"
        value={view.session ?? ALL}
        choices={[{ value: ALL, label: 'All sessions' }, ...sessions]}
        pick={(session) => {
          set('session', session)
        }}
      />
      <Picker
        label="Scope"
        value={view.scope ?? ALL}
        choices={[
          { value: ALL, label: 'All scopes' },
          ...scopes.map((scope) => ({ value: scope, label: scope })),
        ]}
        pick={(scope) => {
          set('scope', scope)
        }}
      />
      <DateRange from={view.from} to={view.to} set={set} />
      <Picker
        label="Results"
        value={view.limit ?? DEFAULT_LIMIT}
        choices={LIMITS.map((limit) => ({ value: limit, label: limit }))}
        pick={(limit) => {
          set('limit', limit === DEFAULT_LIMIT ? '' : limit)
        }}
      />
    </FilterBar>
  )
}
