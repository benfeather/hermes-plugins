import { useId } from 'react'
import type { ReactNode } from 'react'

import { FilterToggle } from './icon-button.tsx'
import { SearchInput } from './search-input.tsx'
import { useStoredFlag } from './stored-flag.ts'

export interface FilterBarProps {
  readonly label: string
  readonly searchLabel: string
  readonly placeholder: string
  readonly q: string | undefined
  readonly search: (q: string) => void
  /** Called on Enter in the search box, for a search that runs only when submitted. */
  readonly submit?: (() => void) | undefined
  /** Whether a filter in the panel is set, which the toggle shows while the panel is closed. */
  readonly active: boolean
  /** The storage key of the panel's open state, which every bar under the same key shares. */
  readonly panelKey: string
  readonly children: ReactNode
}

/**
 * A search box, and beside it a toggle for a panel of the other filters, which shows a dot while
 * the closed panel holds a filter. The panel stays open or closed across mounts.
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
  panelKey,
  children,
}: FilterBarProps): ReactNode {
  const panelId = useId()
  const [open, setOpen] = useStoredFlag(panelKey)
  return (
    <div role="search" aria-label={label} className="ui-filter-bar">
      <div className="ui-filter-bar-search">
        <SearchInput
          label={searchLabel}
          placeholder={placeholder}
          value={q}
          change={search}
          submit={submit}
        />
        <FilterToggle open={open} toggle={setOpen} active={active} controls={panelId} />
      </div>
      <div id={panelId} hidden={!open} className="ui-filter-panel">
        {children}
      </div>
    </div>
  )
}
