import type { StyleRule } from './styles.ts'
import { theme } from './theme.ts'

// The controls' row sets the bar's height, so every page's bar is as tall: the Webapp's 2.25rem
// select, padded above and below. The title and the 3rem tabs fit inside that row, so neither sets
// the height.
const controlHeight = '2.25rem'
const controlsPadding = '.5rem'

/** The top bar's rules: one height on every page, the one divider below it, and its controls
 * wrapping under its title and tabs when narrow. */
export const topBarRules: readonly StyleRule[] = [
  [
    '.ui-top-bar',
    `display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 1rem;min-height:calc(${controlHeight} + 2 * ${controlsPadding} + ${theme.dividerWidth});padding:0 1rem;border-bottom:${theme.divider}`,
  ],
  ['.ui-top-bar-start', 'display:flex;align-items:center;gap:1rem'],
  // The Webapp types each h1 on a page surface as a display title, at :root[data-shell]
  // [data-page-surface] h1; this selector outweighs it, so the title stays at the tabs' size
  [
    '.ui-top-bar .ui-top-bar-start h1.ui-top-bar-title',
    `margin:0;white-space:nowrap;font-family:var(--portal-font-body,inherit);font-size:${theme.bodySize};line-height:1.25rem;letter-spacing:0;font-weight:${theme.semiboldWeight};color:${theme.primaryText}`,
  ],
  ['.ui-top-bar-divider', `align-self:center;height:1.25rem;border-left:${theme.divider}`],
  // The Webapp's own page tabs draw a divider, which the bar's replaces
  ['.ui-top-bar .portal-page-tabs', 'border-bottom:0'],
  [
    '.ui-top-bar-controls',
    `display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;padding-block:${controlsPadding}`,
  ],
]

/** A narrow page's top bar: the title and tabs shrink to the bar's width, and the tabs scroll
 * sideways under a finger rather than push the page wider. */
export const topBarNarrowRules: readonly StyleRule[] = [
  ['.ui-top-bar-start', 'min-width:0;max-width:100%'],
  ['.ui-top-bar .portal-page-tabs', 'min-width:0;overflow-x:auto;scrollbar-width:none'],
  ['.ui-top-bar-controls', 'min-width:0'],
]
