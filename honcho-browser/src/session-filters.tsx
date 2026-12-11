import { Input } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

import type { HistoryMode, SessionsView } from './location.ts'
import { Picker } from './scope-bar.tsx'

// The scope picker's "every scope" choice: Honcho's scope names never hold a `*`
const ALL_SCOPES = '*'

/** The Sessions sidebar's filters, the scopes to offer, and what changing one does. */
export interface SessionFiltersProps {
  readonly view: SessionsView
  readonly scopes: readonly string[]
  readonly change: (view: SessionsView, mode?: HistoryMode) => void
}

/**
 * The filters above the Sessions sidebar: scope, a date range, and text a session's Hermes title or
 * its summaries contain.
 * @param props - The view, the scopes to offer, and what changing a filter does.
 * @returns The filters.
 */
export function SessionFilters({ view, scopes, change }: SessionFiltersProps): ReactNode {
  const set = (name: 'scope' | 'from' | 'to' | 'q', value: string): void => {
    change({ ...view, [name]: value || undefined }, 'replace')
  }
  return (
    <div role="search" aria-label="Session filters" className="honcho-browser-filters">
      <Picker
        label="Scope"
        value={view.scope ?? ALL_SCOPES}
        choices={[
          { value: ALL_SCOPES, label: 'All scopes' },
          ...scopes.map((scope) => ({ value: scope, label: scope })),
        ]}
        pick={(scope) => {
          set('scope', scope === ALL_SCOPES ? '' : scope)
        }}
      />
      <div className="honcho-browser-dates">
        <Input
          type="date"
          aria-label="From"
          value={view.from ?? ''}
          max={view.to}
          onChange={(event) => {
            set('from', event.currentTarget.value)
          }}
        />
        <Input
          type="date"
          aria-label="To"
          value={view.to ?? ''}
          min={view.from}
          onChange={(event) => {
            set('to', event.currentTarget.value)
          }}
        />
      </div>
      <Input
        type="search"
        aria-label="Search sessions"
        placeholder="Title or summary contains…"
        value={view.q ?? ''}
        onChange={(event) => {
          set('q', event.currentTarget.value)
        }}
      />
    </div>
  )
}
