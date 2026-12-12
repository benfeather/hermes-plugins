import type { ReactNode } from 'react'

import { ContentColumn } from './content-column.tsx'

/** A page split into a sidebar and the detail of what it selects. */
export interface SidebarLayoutProps {
  /** The sidebar's and the detail's accessible names. */
  readonly sidebar: string
  readonly detail: string
  /** What heads the sidebar, as its search and filters, which stays put while the list scrolls. */
  readonly header?: ReactNode
  readonly children: readonly [ReactNode, ReactNode]
}

/**
 * A full-height page of a sidebar divided off from the detail beside it, the detail in a content
 * column. The sidebar's header stays at its top while the list under it scrolls.
 * @param props - The two parts' names and contents, and the sidebar's header.
 * @returns The page.
 */
export function SidebarLayout({
  sidebar,
  detail,
  header,
  children,
}: SidebarLayoutProps): ReactNode {
  return (
    <div className="ui-sidebar-layout">
      {/* A nav, not an aside: the Webapp zeroes the side borders of every aside in its layout,
          which would take the divider with them */}
      <nav aria-label={sidebar} className="ui-sidebar">
        {header === undefined ? undefined : <div className="ui-sidebar-header">{header}</div>}
        <div className="ui-sidebar-list">{children[0]}</div>
      </nav>
      <section aria-label={detail} className="ui-detail">
        <ContentColumn>{children[1]}</ContentColumn>
      </section>
    </div>
  )
}
