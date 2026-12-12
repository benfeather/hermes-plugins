import type { StyleRule } from './styles.ts'

/** The top bar's rules: a divider below it, and its controls wrapping under its start when narrow. */
export const topBarRules: readonly StyleRule[] = [
  [
    '.ui-top-bar',
    'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 1rem;padding:0 1rem;border-bottom:1px solid var(--portal-stroke-divider,var(--ui-stroke-secondary))',
  ],
  // The bar draws the divider, so tabs in it draw none of their own
  ['.ui-top-bar .portal-page-tabs', 'border-bottom:0'],
  [
    '.ui-top-bar-controls',
    'display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;padding-block:.5rem',
  ],
]
