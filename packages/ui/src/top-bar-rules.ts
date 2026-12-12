import type { StyleRule } from './styles.ts'

/** The top bar's rules: one height on every page, a divider below it, and its controls wrapping
 * under its title and tabs when narrow. */
export const topBarRules: readonly StyleRule[] = [
  // The min-height is the controls' row, a 2.25rem picker padded .5rem each side, plus the divider
  [
    '.ui-top-bar',
    'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 1rem;min-height:calc(3.25rem + 1px);padding:0 1rem;border-bottom:1px solid var(--portal-stroke-divider,var(--ui-stroke-secondary))',
  ],
  ['.ui-top-bar-start', 'display:flex;align-items:center;gap:1.5rem'],
  // The Webapp types a page's h1 as its display title, so the title takes only its spacing here
  ['.ui-top-bar-title', 'margin:0;white-space:nowrap'],
  // The bar draws the divider, so tabs in it draw none of their own
  ['.ui-top-bar .portal-page-tabs', 'border-bottom:0'],
  [
    '.ui-top-bar-controls',
    'display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;padding-block:.5rem',
  ],
]
