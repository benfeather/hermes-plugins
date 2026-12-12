import type { ReactNode } from 'react'

/** What a page's top bar shows: its title, its tabs after it, and the controls at its end. */
export interface TopBarProps {
  /** The page's name, shown first as its heading. */
  readonly title: string
  /** The page's tabs, after its title. */
  readonly tabs?: ReactNode
  /** The controls at the bar's end. */
  readonly children?: ReactNode
}

/**
 * A page's top bar: its title and tabs at the start and its controls at the end, wrapping onto a
 * second line when the page is narrow.
 * @param props - The bar's title, its tabs and its controls.
 * @returns The bar.
 */
export function TopBar({ title, tabs, children }: TopBarProps): ReactNode {
  return (
    <header className="ui-top-bar">
      <div className="ui-top-bar-start">
        <h1 className="ui-top-bar-title">{title}</h1>
        {tabs}
      </div>
      <div className="ui-top-bar-controls">{children}</div>
    </header>
  )
}
