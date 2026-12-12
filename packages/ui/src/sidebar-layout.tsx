import type { ReactNode } from 'react'

/** A page split into a sidebar and the detail of what it selects. */
export interface SidebarLayoutProps {
  /** The sidebar's and the detail's accessible names. */
  readonly sidebar: string
  readonly detail: string
  /** The sidebar's contents, then the detail. */
  readonly children: readonly [ReactNode, ReactNode]
}

/**
 * A full-height page of a sidebar divided off from the detail beside it.
 * @param props - The two parts' names and contents.
 * @returns The page.
 */
export function SidebarLayout({ sidebar, detail, children }: SidebarLayoutProps): ReactNode {
  return (
    <div className="ui-sidebar-layout">
      {/* A nav, not an aside: the Webapp zeroes the side borders of every aside in its layout,
          which would take the divider with them */}
      <nav aria-label={sidebar} className="ui-sidebar">
        {children[0]}
      </nav>
      <section aria-label={detail} className="ui-detail">
        {children[1]}
      </section>
    </div>
  )
}
