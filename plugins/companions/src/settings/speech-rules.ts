import type { StyleRule } from '@hermes-plugins/ui'

/** The rules of the settings drawer's speech sections. */
export const speechRules: readonly StyleRule[] = [
  ['.companions-switch', 'display:flex;align-items:center;gap:.5rem;cursor:pointer'],
  ['.companions-switch input', 'margin:0;accent-color:var(--ui-accent)'],
]
