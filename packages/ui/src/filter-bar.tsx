import { useId } from 'react'
import type { ReactNode } from 'react'

import { FilterToggle } from './icon-button.tsx'
import { SearchInput } from './search-input.tsx'
import type { SearchInputProps } from './search-input.tsx'
import { useStoredFlag } from './stored-flag.ts'

/** A filter bar's label, its search box, and the panel of its other filters. */
export interface FilterBarProps {
  readonly label: string
  readonly search: SearchInputProps
  /** Whether a filter in the panel is set, which the toggle shows while the panel is closed. */
  readonly active: boolean
  /** The storage key of the panel's open state, which every bar under the same key shares. */
  readonly panelKey: string
  readonly children: ReactNode
}

/**
 * A search box, and beside it a toggle for a panel of the other filters, which shows a dot while
 * the closed panel holds a filter. The panel stays open or closed across mounts.
 * @param props - The label, the search box, whether a panel filter is set, and the panel.
 * @returns The filters.
 */
export function FilterBar({
  label,
  search,
  active,
  panelKey,
  children,
}: FilterBarProps): ReactNode {
  const panelId = useId()
  const [open, setOpen] = useStoredFlag(panelKey)
  return (
    <div role="search" aria-label={label} className="ui-filter-bar">
      <div className="ui-filter-bar-search">
        <SearchInput {...search} />
        <FilterToggle open={open} onToggle={setOpen} active={active} controls={panelId} />
      </div>
      <div id={panelId} hidden={!open} className="ui-filter-panel">
        {children}
      </div>
    </div>
  )
}
