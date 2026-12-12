import type { ReactNode } from 'react'

import { DateRange, FilterBar } from './filter-bar.tsx'
import type { DreamsView, HistoryMode } from './location.ts'
import { Picker } from './scope-bar.tsx'

// A picker's "no filter" choice: Honcho's dream types never hold a `*`
const ALL = '*'
// Honcho's dream types, as its scheduler names them
const TYPES = ['omni', 'card_refresh'] as const

/**
 * A dream type as the page shows it.
 * @param type - Honcho's name for it, as `card_refresh`.
 * @returns Its words, as "card refresh".
 */
export function typeLabel(type: string): string {
  return type.replaceAll('_', ' ')
}

/** The Dreams sidebar's filters, the peer, and what changing one does. */
export interface DreamFiltersProps {
  readonly view: DreamsView
  readonly peer: string | undefined
  readonly change: (view: DreamsView, mode?: HistoryMode) => void
}

type Filter = 'direction' | 'type' | 'from' | 'to' | 'q'

/**
 * Whether a filter in the Dreams panel is set.
 * @param view - The Dreams view.
 * @returns Whether the panel narrows the list.
 */
export function panelFiltered(view: DreamsView): boolean {
  return Boolean(view.direction ?? view.type ?? view.from ?? view.to)
}

/**
 * The filters above the Dreams sidebar: a search for text in a run's conclusions, and a toggle for
 * a panel holding the direction, the type and a date range.
 * @param props - The view, the peer, and what changing a filter does.
 * @returns The filters.
 */
export function DreamFilters({ view, peer = '', change }: DreamFiltersProps): ReactNode {
  const set = (name: Filter, value: string): void => {
    change({ ...view, [name]: value === ALL ? undefined : value || undefined }, 'replace')
  }
  // A type from a link may be one Honcho has added since, so the picker offers it too
  const types = [...new Set([...TYPES, ...(view.type === undefined ? [] : [view.type])])]
  return (
    <FilterBar
      label="Dream run filters"
      searchLabel="Search dream runs"
      placeholder="A conclusion contains…"
      q={view.q}
      search={(q) => {
        set('q', q)
      }}
      active={panelFiltered(view)}
    >
      <Picker
        label="Direction"
        value={view.direction === 'made' ? 'made' : ALL}
        choices={[
          { value: ALL, label: `About ${peer}` },
          { value: 'made', label: `By ${peer}` },
        ]}
        pick={(direction) => {
          set('direction', direction)
        }}
      />
      <Picker
        label="Type"
        value={view.type ?? ALL}
        choices={[
          { value: ALL, label: 'All types' },
          ...types.map((type) => ({ value: type, label: typeLabel(type) })),
        ]}
        pick={(type) => {
          set('type', type)
        }}
      />
      <DateRange from={view.from} to={view.to} set={set} />
    </FilterBar>
  )
}
