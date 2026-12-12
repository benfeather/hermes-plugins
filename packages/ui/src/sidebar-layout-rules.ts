import type { StyleRule } from './styles.ts'
import { theme } from './theme.ts'

/** The sidebar layout's rules: a bounded sidebar, divided off from the detail beside it, each
 * scrolling on its own, and the content column that caps every detail pane at one reading width. */
export const sidebarLayoutRules: readonly StyleRule[] = [
  [
    '.ui-sidebar-layout',
    'display:grid;grid-template-columns:minmax(16rem,22rem) minmax(0,1fr);height:100%;min-height:0',
  ],
  // The sidebar's stroke is --ui-stroke-secondary, a shade darker than the page's divider
  [
    '.ui-sidebar',
    `display:flex;flex-direction:column;gap:.5rem;min-height:0;overflow:auto;padding:.75rem .5rem;border-right:${theme.dividerWidth} solid var(--ui-stroke-secondary)`,
  ],
  ['.ui-detail', 'min-width:0;overflow:auto;padding:1rem 1.5rem'],
  ['.ui-content-column', 'max-width:48rem;margin:0 auto'],
]
