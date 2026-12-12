import { Button, Codicon, Input } from '@hermes/plugin-sdk'
import { useId } from 'react'
import type { ReactNode } from 'react'

import type { HistoryMode, SessionsView } from './location.ts'
import { Picker } from './scope-bar.tsx'
import { useStoredFlag } from './stored-flag.ts'

// The scope picker's "every scope" choice: Honcho's scope names never hold a `*`
const ALL_SCOPES = '*'

// Where the panel's open state is kept, so it outlasts a switch of tab
const PANEL_OPEN = 'honcho-browser:filters-open'

/** The Sessions sidebar's filters, the scopes to offer, and what changing one does. */
export interface SessionFiltersProps {
  readonly view: SessionsView
  readonly scopes: readonly string[]
  readonly change: (view: SessionsView, mode?: HistoryMode) => void
}

type Filter = 'scope' | 'from' | 'to' | 'q'

interface PanelProps extends SessionFiltersProps {
  readonly id: string
  readonly open: boolean
  readonly set: (name: Filter, value: string) => void
}

function FilterPanel({ id, open, view, scopes, set }: PanelProps): ReactNode {
  return (
    <div id={id} hidden={!open} className="honcho-browser-filter-panel">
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
    </div>
  )
}

/**
 * The filters above the Sessions sidebar: a search for text in a session's Hermes title or its
 * summaries, and a toggle for a panel holding the scope and a date range. The toggle shows when
 * the closed panel holds a filter.
 * @param props - The view, the scopes to offer, and what changing a filter does.
 * @returns The filters.
 */
export function SessionFilters(props: SessionFiltersProps): ReactNode {
  const { view, change } = props
  const panelId = useId()
  const [open, setOpen] = useStoredFlag(PANEL_OPEN)
  const set = (name: Filter, value: string): void => {
    change({ ...view, [name]: value || undefined }, 'replace')
  }
  const hiddenFilters = !open && Boolean(view.scope ?? view.from ?? view.to)
  return (
    <div role="search" aria-label="Session filters" className="honcho-browser-filters">
      <div className="honcho-browser-search">
        <Input
          type="search"
          aria-label="Search sessions"
          placeholder="Title or summary contains…"
          value={view.q ?? ''}
          onChange={(event) => {
            set('q', event.currentTarget.value)
          }}
        />
        <Button
          variant="ghost"
          size="sm"
          aria-label={hiddenFilters ? 'Filters (some set)' : 'Filters'}
          title="Filters"
          aria-expanded={open}
          aria-controls={panelId}
          className="honcho-browser-filter-toggle"
          onClick={() => {
            setOpen(!open)
          }}
        >
          <Codicon name="filter" aria-hidden="true" />
          {hiddenFilters ? (
            <span aria-hidden="true" className="honcho-browser-filter-dot" />
          ) : undefined}
        </Button>
      </div>
      <FilterPanel {...props} id={panelId} open={open} set={set} />
    </div>
  )
}
