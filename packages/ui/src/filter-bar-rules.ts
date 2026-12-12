import type { StyleRule } from './styles.ts'

/** The filter bar's rules: the search box filling the row beside the toggle, and the panel's
 * filters stacked under it. */
export const filterBarRules: readonly StyleRule[] = [
  ['.ui-filter-bar', 'display:flex;flex-direction:column;gap:.5rem;padding:0 .25rem .25rem'],
  ['.ui-filter-bar-search', 'display:flex;align-items:center;gap:.25rem'],
  ['.ui-filter-bar-search>input', 'flex:1;min-width:0'],
  ['.ui-filter-panel', 'display:flex;flex-direction:column;gap:.5rem'],
  ['.ui-filter-panel[hidden]', 'display:none'],
]
