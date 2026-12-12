import type { StyleRule } from './styles.ts'
import { theme } from './theme.ts'

/** The sidebar layout's rules: a bounded sidebar, divided off from the detail beside it, each
 * scrolling on its own, the sidebar's header held above its scrolling list, and the content
 * column that caps every detail pane at one reading width. The back bar shows only when narrow. */
export const sidebarLayoutRules: readonly StyleRule[] = [
  [
    '.ui-sidebar-layout',
    'display:grid;grid-template-columns:minmax(16rem,22rem) minmax(0,1fr);height:100%;min-height:0',
  ],
  // The sidebar's stroke is --ui-stroke-secondary, a shade darker than the page's divider
  [
    '.ui-sidebar',
    `display:flex;flex-direction:column;min-height:0;border-right:${theme.dividerWidth} solid var(--ui-stroke-secondary)`,
  ],
  ['.ui-sidebar-header', `flex:none;padding:.75rem .5rem;border-bottom:${theme.divider}`],
  [
    '.ui-sidebar-list',
    'display:flex;flex-direction:column;flex:1;gap:.5rem;min-height:0;overflow:auto;padding:.5rem',
  ],
  ['.ui-detail', 'min-width:0;overflow:auto;padding:1rem 1.5rem'],
  ['.ui-detail-back', 'display:none'],
  ['.ui-content-column', 'max-width:48rem;margin:0 auto'],
]

/** A narrow page's sidebar layout: one pane at a time, the list until something is open, then
 * the detail under a bar that goes back to the list. Both panes share one grid cell, and the
 * one not shown is only hidden, so each keeps its scroll position. */
export const sidebarLayoutNarrowRules: readonly StyleRule[] = [
  [
    '.ui-sidebar-layout',
    'grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)',
  ],
  ['.ui-sidebar-layout>:is(.ui-sidebar,.ui-detail)', 'grid-area:2/1'],
  ['.ui-sidebar', 'border-right:0'],
  ['.ui-detail', 'padding:1rem'],
  ['.ui-sidebar-layout[data-detail-open] .ui-sidebar', 'visibility:hidden'],
  ['.ui-sidebar-layout:not([data-detail-open]) .ui-detail', 'visibility:hidden'],
  [
    '.ui-sidebar-layout[data-detail-open] .ui-detail-back',
    `display:flex;grid-area:1/1;padding:.25rem .5rem;border-bottom:${theme.divider}`,
  ],
]
