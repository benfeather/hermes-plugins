import { Button, Codicon, Input } from '@hermes/plugin-sdk'
import { useId } from 'react'
import type { ReactNode } from 'react'

import { Picker } from './scope-bar.tsx'
import type { Choice } from './scope-bar.tsx'
import { useStoredFlag } from './stored-flag.ts'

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

/** A filter's picker: the picked value, or undefined for all; its choices; and what picking does. */
export interface FilterPickerProps {
  readonly label: string
  readonly value: string | undefined
  /** The label of the choice that sets no filter, as "All sessions". */
  readonly allLabel: string
  readonly choices: readonly Choice[]
  readonly pick: (value: string | undefined) => void
}

// The select needs a string for every choice, so each value is tagged, and no value can pass for
// the "all" choice
const ALL_CHOICE = 'all'
const tagged = (value: string): string => `=${value}`

/**
 * A picker for one filter, whose first choice sets none.
 * @param props - The label, the picked value, the choices, and what picking one does.
 * @returns The picker.
 */
export function FilterPicker({
  label,
  value,
  allLabel,
  choices,
  pick,
}: FilterPickerProps): ReactNode {
  return (
    <Picker
      label={label}
      value={value === undefined ? ALL_CHOICE : tagged(value)}
      choices={[
        { value: ALL_CHOICE, label: allLabel },
        ...choices.map((choice) => ({ value: tagged(choice.value), label: choice.label })),
      ]}
      pick={(picked) => {
        pick(picked === ALL_CHOICE ? undefined : picked.slice(1))
      }}
    />
  )
}

/**
 * The picker for the scope (a repository or machine) a list's rows were joined to.
 * @param props - The picked scope, or undefined for all; the scopes; and what picking one does.
 * @returns The picker.
 */
export function ScopeFilter({
  scope,
  scopes,
  pick,
}: {
  readonly scope: string | undefined
  readonly scopes: readonly string[]
  readonly pick: (scope: string | undefined) => void
}): ReactNode {
  return (
    <FilterPicker
      label="Scope"
      value={scope}
      allLabel="All scopes"
      choices={scopes.map((name) => ({ value: name, label: name }))}
      pick={pick}
    />
  )
}
