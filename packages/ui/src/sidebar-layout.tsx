import { Button, Codicon } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

import { ContentColumn } from './content-column.tsx'

/** A page split into a sidebar and the detail of what it selects. */
export interface SidebarLayoutProps {
  /** The sidebar's and the detail's accessible names. */
  readonly sidebar: string
  readonly detail: string
  /** What heads the sidebar, as its search and filters, which stays put while the list scrolls. */
  readonly header?: ReactNode
  /** Given while the detail shows something the sidebar opened, and closes it: a narrow page then
   * shows the detail alone, under a back button that calls this. */
  readonly closeDetail?: (() => void) | undefined
  readonly children: readonly [ReactNode, ReactNode]
}

/**
 * A full-height page of a sidebar divided off from the detail beside it, the detail in a content
 * column. The sidebar's header stays at its top while the list under it scrolls. A narrow page
 * shows one at a time: the sidebar, or the open detail with a way back.
 * @param props - The two parts' names and contents, the sidebar's header, and how to close the
 * open detail.
 * @returns The page.
 */
export function SidebarLayout({
  sidebar,
  detail,
  header,
  closeDetail,
  children,
}: SidebarLayoutProps): ReactNode {
  return (
    <div
      className="ui-sidebar-layout"
      data-detail-open={closeDetail === undefined ? undefined : ''}
    >
      {/* A nav, not an aside: the Webapp zeroes the side borders of every aside in its layout,
          which would take the divider with them */}
      <nav aria-label={sidebar} className="ui-sidebar">
        {header === undefined ? undefined : <div className="ui-sidebar-header">{header}</div>}
        <div className="ui-sidebar-list">{children[0]}</div>
      </nav>
      {closeDetail === undefined ? undefined : (
        <div className="ui-detail-back">
          <Button variant="ghost" size="sm" onClick={closeDetail}>
            <Codicon name="chevron-left" aria-hidden="true" />
            Back
          </Button>
        </div>
      )}
      <section aria-label={detail} className="ui-detail">
        <ContentColumn>{children[1]}</ContentColumn>
      </section>
    </div>
  )
}
