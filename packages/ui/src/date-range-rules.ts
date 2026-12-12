import type { StyleRule } from './styles.ts'

/** The date range's rules: a From row over a To row, each a label beside its day picker. */
export const dateRangeRules: readonly StyleRule[] = [
  [
    '.ui-date-range',
    'display:grid;grid-template-columns:max-content minmax(0,1fr);gap:.5rem .75rem;align-items:center',
  ],
]
