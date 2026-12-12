import type { StyleRule } from './styles.ts'

/** The filter bar's rules: the search box filling the row beside the toggle, and the panel's
 * filters under it on one grid of labels and controls. */
export const filterBarRules: readonly StyleRule[] = [
  ['.ui-filter-bar', 'display:flex;flex-direction:column;gap:.5rem'],
  ['.ui-filter-bar-search', 'display:flex;align-items:center;gap:.25rem'],
  ['.ui-filter-bar-search>input', 'flex:1;min-width:0'],
  // Each of the panel's filters is a row of the panel's grid, its labels in the first column and
  // its controls filling the second, so every label and control lines up. The row's selector
  // outweighs each filter's own layout, as the picker's flex row
  [
    '.ui-filter-panel',
    'display:grid;grid-template-columns:max-content minmax(0,1fr);gap:.5rem .75rem;align-items:center',
  ],
  [
    '.ui-filter-bar .ui-filter-panel>*',
    'display:grid;grid-column:1/-1;grid-template-columns:subgrid;gap:inherit;align-items:center',
  ],
  ['.ui-filter-panel :is(button,input)', 'width:100%;min-width:0;max-width:none'],
  ['.ui-filter-panel[hidden]', 'display:none'],
]
