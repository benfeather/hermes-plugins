import type { StyleRule } from './styles.ts'
import { theme } from './theme.ts'

// The controls' row sets the bar's height, so every page's bar is as tall: the Webapp's 2.25rem
// select, padded above and below. The title (the Webapp's 2.5rem display type at line-height 1.1,
// so 2.75rem) and the 3rem tabs fit inside that row, so neither sets the height.
const controlHeight = '2.25rem'
const controlsPadding = '.5rem'

/** The top bar's rules: one height on every page, the one divider below it, and its controls
 * wrapping under its title and tabs when narrow. */
export const topBarRules: readonly StyleRule[] = [
  [
    '.ui-top-bar',
    `display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 1rem;min-height:calc(${controlHeight} + 2 * ${controlsPadding} + ${theme.dividerWidth});padding:0 1rem;border-bottom:${theme.divider}`,
  ],
  ['.ui-top-bar-start', 'display:flex;align-items:center;gap:1.5rem'],
  // The Webapp types a page's h1 as its display title, so the title takes only its spacing here
  ['.ui-top-bar-title', 'margin:0;white-space:nowrap'],
  // The Webapp's own page tabs draw a divider, which the bar's replaces
  ['.ui-top-bar .portal-page-tabs', 'border-bottom:0'],
  [
    '.ui-top-bar-controls',
    `display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;padding-block:${controlsPadding}`,
  ],
]
