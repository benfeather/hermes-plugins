import type { StyleRule } from './styles.ts'

/** The picker's rules: a muted label beside a trigger of bounded width. */
export const pickerRules: readonly StyleRule[] = [
  ['.ui-picker', 'display:flex;align-items:center;gap:.5rem'],
  [
    '.ui-picker-label',
    'color:var(--portal-text-tertiary,var(--ui-text-tertiary));font-size:var(--portal-type-meta-size,.75rem)',
  ],
  ['.ui-picker-trigger', 'min-width:9rem;max-width:16rem'],
]
