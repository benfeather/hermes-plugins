import { Button, Codicon } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

/** An icon button's glyph and name, what pressing it does, and what it shows beside the glyph. */
export interface IconButtonProps {
  /** The codicon's name, as `refresh`. */
  readonly icon: string
  /** The button's accessible name. */
  readonly label: string
  /** The tooltip, when it differs from the label. */
  readonly title?: string | undefined
  readonly onClick: () => void
  /** Whether the region it controls is open, for a button that shows and hides one. */
  readonly expanded?: boolean | undefined
  /** The id of the region it shows and hides. */
  readonly controls?: string | undefined
  /** A mark over the glyph, hidden from assistive technology. */
  readonly children?: ReactNode
}

/**
 * A small ghost button in the Webapp's own style that shows only a codicon.
 * @param props - The icon, the label, what pressing does, and what it controls.
 * @returns The button.
 */
export function IconButton({
  icon,
  label,
  title = label,
  onClick,
  expanded,
  controls,
  children,
}: IconButtonProps): ReactNode {
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-label={label}
      title={title}
      aria-expanded={expanded}
      aria-controls={controls}
      className="ui-icon-button"
      onClick={onClick}
    >
      <Codicon name={icon} aria-hidden="true" />
      {children}
    </Button>
  )
}

/**
 * The refresh button of a page's top bar.
 * @param props - What refreshing does.
 * @returns The button.
 */
export function RefreshButton({ refresh }: { readonly refresh: () => void }): ReactNode {
  return <IconButton icon="refresh" label="Refresh" onClick={refresh} />
}

/** Whether a filter panel is open and holds a set filter, the panel's id, and what toggling does. */
export interface FilterToggleProps {
  readonly open: boolean
  readonly toggle: (open: boolean) => void
  /** Whether a filter in the panel is set, which the toggle shows with a dot while it is closed. */
  readonly active: boolean
  /** The panel's id. */
  readonly controls: string
}

/**
 * The button that opens and closes a filter panel, with a dot while the closed panel holds a filter.
 * @param props - The panel's state and id, and what toggling does.
 * @returns The button.
 */
export function FilterToggle({ open, toggle, active, controls }: FilterToggleProps): ReactNode {
  const hiddenFilters = !open && active
  return (
    <IconButton
      icon="filter"
      label={hiddenFilters ? 'Filters (some set)' : 'Filters'}
      title="Filters"
      expanded={open}
      controls={controls}
      onClick={() => {
        toggle(!open)
      }}
    >
      {hiddenFilters ? <span aria-hidden="true" className="ui-filter-dot" /> : undefined}
    </IconButton>
  )
}
