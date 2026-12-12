import type { ReactNode } from 'react'

/** What a page's top bar shows at its start, and the controls at its end. */
export interface TopBarProps {
  /** The bar's start, as a page's tabs or its title. */
  readonly start: ReactNode
  /** The controls at the bar's end. */
  readonly children?: ReactNode
}

/**
 * A page's top bar: its tabs or title at the start and its controls at the end, wrapping onto a
 * second line when the page is narrow.
 * @param props - The bar's start and its controls.
 * @returns The bar.
 */
export function TopBar({ start, children }: TopBarProps): ReactNode {
  return (
    <header className="ui-top-bar">
      {start}
      <div className="ui-top-bar-controls">{children}</div>
    </header>
  )
}
