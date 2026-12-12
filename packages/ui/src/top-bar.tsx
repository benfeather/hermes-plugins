import type { ReactNode } from 'react'

/** A top bar's title, its tabs and its controls. */
export interface TopBarProps {
  readonly title: string
  readonly tabs?: ReactNode
  readonly children?: ReactNode
}

/**
 * A page's top bar: its title and tabs at the start, a divider between them, and its controls at the end, wrapping onto a
 * second line when the page is narrow.
 * @param props - The bar's title, its tabs and its controls.
 * @returns The bar.
 */
export function TopBar({ title, tabs, children }: TopBarProps): ReactNode {
  return (
    <header className="ui-top-bar">
      <div className="ui-top-bar-start">
        <h1 className="ui-top-bar-title">{title}</h1>
        {tabs === undefined ? undefined : (
          <>
            <span aria-hidden="true" className="ui-top-bar-divider" />
            {tabs}
          </>
        )}
      </div>
      <div className="ui-top-bar-controls">{children}</div>
    </header>
  )
}
