import type { StyleRule } from './styles.ts'
import { theme } from './theme.ts'

/** The sidebar layout's rules: a bounded sidebar, divided off from the detail beside it, each
 * scrolling on its own, the sidebar's header held above its scrolling list, and the content
 * column that caps every detail pane at one reading width. */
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
  ['.ui-content-column', 'max-width:48rem;margin:0 auto'],
]
