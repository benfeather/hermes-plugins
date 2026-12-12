import type { ReactNode } from 'react'

import { DateRange, FilterBar } from './filter-bar.tsx'
import type { ConclusionsView, HistoryMode } from './location.ts'
import { Picker } from './scope-bar.tsx'
import type { Choice } from './scope-bar.tsx'

// A picker's "no filter" choice: Honcho's levels and session IDs never hold a `*`
const ALL = '*'
const LEVELS = ['explicit', 'deductive', 'inductive', 'contradiction'] as const

/** The Conclusions sidebar's filters, the peer's sessions to offer, and what changing one does. */
export interface ConclusionFiltersProps {
  readonly view: ConclusionsView
  readonly peer: string | undefined
  /** The peer's sessions, as the session picker offers them. */
  readonly sessions: readonly Choice[]
  readonly change: (view: ConclusionsView, mode?: HistoryMode) => void
}

type Filter = 'direction' | 'level' | 'session' | 'from' | 'to' | 'q'

/**
 * Whether a filter in the Conclusions panel is set.
 * @param view - The Conclusions view.
 * @returns Whether the panel narrows the list.
 */
export function panelFiltered(view: ConclusionsView): boolean {
  return Boolean(view.direction ?? view.level ?? view.session ?? view.from ?? view.to)
}

/**
 * The filters above the Conclusions sidebar: a search for text in a conclusion, and a toggle for a
 * panel holding the direction, the level, the session and a date range.
 * @param props - The view, the peer, its sessions, and what changing a filter does.
 * @returns The filters.
 */
export function ConclusionFilters({
  view,
  peer = '',
  sessions,
  change,
}: ConclusionFiltersProps): ReactNode {
  const set = (name: Filter, value: string): void => {
    change({ ...view, [name]: value === ALL ? undefined : value || undefined }, 'replace')
  }
  return (
    <FilterBar
      label="Conclusion filters"
      searchLabel="Search conclusions"
      placeholder="Conclusion contains…"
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
          { value: 'made', label: `Made by ${peer}` },
        ]}
        pick={(direction) => {
          set('direction', direction)
        }}
      />
      <Picker
        label="Level"
        value={view.level ?? ALL}
        choices={[
          { value: ALL, label: 'All levels' },
          ...LEVELS.map((level) => ({ value: level, label: level })),
        ]}
        pick={(level) => {
          set('level', level)
        }}
      />
      <Picker
        label="Session"
        value={view.session ?? ALL}
        choices={[{ value: ALL, label: 'All sessions' }, ...sessions]}
        pick={(session) => {
          set('session', session)
        }}
      />
      <DateRange from={view.from} to={view.to} set={set} />
    </FilterBar>
  )
}
