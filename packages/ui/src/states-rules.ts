import type { StyleRule } from './styles.ts'

/** The empty and placeholder states' rules: placeholder lines shaped like text, errors in red. */
export const statesRules: readonly StyleRule[] = [
  ['.ui-status', 'margin:0;padding:1rem 0;color:var(--portal-text-danger,var(--ui-red))'],
  [
    '.ui-placeholder',
    'display:flex;flex-direction:column;gap:1.25rem;max-width:56rem;opacity:.6;transition:opacity var(--portal-motion-base,.2s)',
  ],
  ['.ui-skeleton-title', 'height:.875rem;width:70%;margin-block:.0625rem'],
  ['.ui-skeleton-meta', 'height:.625rem;width:55%;margin-block:.0625rem'],
]
