import type { StyleRule } from './styles.ts'

/** The sidebar layout's rules: a bounded sidebar and its divider, each part scrolling on its own. */
export const sidebarLayoutRules: readonly StyleRule[] = [
  [
    '.ui-sidebar-layout',
    'display:grid;grid-template-columns:minmax(16rem,22rem) minmax(0,1fr);height:100%;min-height:0',
  ],
  [
    '.ui-sidebar',
    'display:flex;flex-direction:column;gap:.5rem;min-height:0;overflow:auto;padding:.75rem .5rem;border-right:1px solid var(--ui-stroke-secondary)',
  ],
  ['.ui-detail', 'min-width:0;overflow:auto;padding:1rem 1.5rem'],
]
