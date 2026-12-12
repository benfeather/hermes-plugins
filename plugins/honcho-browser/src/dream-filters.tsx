import { DateRange, FilterBar, Picker } from '@hermes-plugins/ui'
import type { ReactNode } from 'react'

import { DirectionPicker, FILTERS_OPEN } from './filter-pickers.tsx'
import type { DreamsView, HistoryMode } from './location.ts'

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
    change({ ...view, [name]: value || undefined }, 'replace')
  }
  // A type from a link may be one Honcho has added since, so the picker offers it too
  const types = [...new Set([...TYPES, ...(view.type === undefined ? [] : [view.type])])]
  return (
    <FilterBar
      label="Dream run filters"
      search={{
        label: 'Search dream runs',
        placeholder: 'A conclusion contains…',
        value: view.q,
        onChange: (q) => {
          set('q', q)
        },
      }}
      active={panelFiltered(view)}
      panelKey={FILTERS_OPEN}
    >
      <DirectionPicker
        direction={view.direction}
        about={`About ${peer}`}
        made={`By ${peer}`}
        pick={(direction) => {
          set('direction', direction ?? '')
        }}
      />
      <Picker
        label="Type"
        value={view.type}
        unsetLabel="All types"
        choices={types.map((type) => ({ value: type, label: typeLabel(type) }))}
        onChange={(type) => {
          set('type', type ?? '')
        }}
      />
      <DateRange from={view.from} to={view.to} onChange={set} />
    </FilterBar>
  )
}
