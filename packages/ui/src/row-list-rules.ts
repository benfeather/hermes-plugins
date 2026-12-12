import type { StyleRule } from './styles.ts'

const selected = 'var(--portal-surface-selected,var(--ui-row-active-background))'

/** The row list's rules: rows that highlight on hover and when current, dimmed while a page loads. */
export const rowListRules: readonly StyleRule[] = [
  ['.ui-rows', 'display:flex;flex-direction:column;gap:1px;margin:0;padding:0;list-style:none'],
  [
    '.ui-rows[aria-busy=true]>li>button',
    'opacity:.6;transition:opacity var(--portal-motion-base,.2s)',
  ],
  [
    '.ui-row',
    'display:flex;flex-direction:column;gap:.25rem;width:100%;padding:.5rem .625rem;border:0;border-radius:var(--portal-radius-control,.375rem);background:none;color:inherit;font:inherit;text-align:left',
  ],
  ['button.ui-row', 'cursor:pointer'],
  [
    'button.ui-row:hover',
    'background:var(--portal-surface-row-hover,var(--ui-row-hover-background))',
  ],
  ['.ui-row[aria-current=true]', `background:${selected}`],
  ['.ui-load-more', 'align-self:center;margin:.25rem 0'],
]
