import { Button, Codicon, Input } from '@hermes/plugin-sdk'
import { useId } from 'react'
import type { ReactNode } from 'react'

import { Picker } from './scope-bar.tsx'
import { useStoredFlag } from './stored-flag.ts'

// Where the panel's open state is kept, so it outlasts a switch of tab and is shared by every tab
const PANEL_OPEN = 'honcho-browser:filters-open'

/** A sidebar's search text, the panel of its other filters, and what changing the text does. */
export interface FilterBarProps {
  /** The name of the filters as a whole, as "Session filters". */
  readonly label: string
  readonly searchLabel: string
  readonly placeholder: string
  readonly q: string | undefined
  readonly search: (q: string) => void
  /** Called on Enter in the search box, for a search that runs only when submitted. */
  readonly submit?: (() => void) | undefined
  /** Whether a filter in the panel is set, which the toggle shows while the panel is closed. */
  readonly active: boolean
  /** The panel's filters. */
  readonly children: ReactNode
}

/**
 * The filters above a sidebar: a search box, and beside it a toggle for a panel of the other
 * filters, which shows a dot while the closed panel holds a filter. The panel stays open or closed
 * across tabs.
 * @param props - The labels, the search text, whether a panel filter is set, and the panel.
 * @returns The filters.
 */
export function FilterBar({
  label,
  searchLabel,
  placeholder,
  q,
  search,
  submit,
  active,
  children,
}: FilterBarProps): ReactNode {
  const panelId = useId()
  const [open, setOpen] = useStoredFlag(PANEL_OPEN)
  const hiddenFilters = !open && active
  return (
    <div role="search" aria-label={label} className="honcho-browser-filters">
      <div className="honcho-browser-search">
        <Input
          type="search"
          aria-label={searchLabel}
          placeholder={placeholder}
          value={q ?? ''}
          onChange={(event) => {
            search(event.currentTarget.value)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') submit?.()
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
      <div id={panelId} hidden={!open} className="honcho-browser-filter-panel">
        {children}
      </div>
    </div>
  )
}

/** A range of days, as `YYYY-MM-DD`, and what changing either end does. */
export interface DateRangeProps {
  readonly from: string | undefined
  readonly to: string | undefined
  readonly set: (end: 'from' | 'to', day: string) => void
}

/**
 * The From and To day pickers of a filter panel, each bounded by the other.
 * @param props - The range, and what changing either end does.
 * @returns The pickers.
 */
export function DateRange({ from, to, set }: DateRangeProps): ReactNode {
  return (
    <div className="honcho-browser-dates">
      <Input
        type="date"
        aria-label="From"
        value={from ?? ''}
        max={to}
        onChange={(event) => {
          set('from', event.currentTarget.value)
        }}
      />
      <Input
        type="date"
        aria-label="To"
        value={to ?? ''}
        min={from}
        onChange={(event) => {
          set('to', event.currentTarget.value)
        }}
      />
    </div>
  )
}

/** Which of a row's peers the sidebar's peer is, the labels of both choices, and what picking does. */
export interface DirectionPickerProps {
  /** `made` for the rows the peer made; otherwise those about the peer. */
  readonly direction: string | undefined
  readonly about: string
  readonly made: string
  /** Picks `made`, or the empty string for rows about the peer. */
  readonly pick: (direction: string) => void
}

/**
 * A filter panel's Direction picker: rows about the peer, or rows the peer made.
 * @param props - The direction, the choices' labels, and what picking one does.
 * @returns The picker.
 */
export function DirectionPicker({ direction, about, made, pick }: DirectionPickerProps): ReactNode {
  return (
    <Picker
      label="Direction"
      value={direction === 'made' ? 'made' : 'about'}
      choices={[
        { value: 'about', label: about },
        { value: 'made', label: made },
      ]}
      pick={(picked) => {
        pick(picked === 'made' ? picked : '')
      }}
    />
  )
}
