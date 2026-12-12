import type { StyleRule } from './styles.ts'

/** The date range's rules: its two day pickers side by side, sharing the width. */
export const dateRangeRules: readonly StyleRule[] = [
  ['.ui-date-range', 'display:grid;grid-template-columns:1fr 1fr;gap:.5rem'],
]
