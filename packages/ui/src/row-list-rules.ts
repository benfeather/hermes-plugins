import type { StyleRule } from './styles.ts'
import { theme } from './theme.ts'

/** The row list's rules: stacked rows that highlight on hover and while current, dimmed while a
 * page loads, and the "Load more" button under them. */
export const rowListRules: readonly StyleRule[] = [
  ['.ui-rows', 'display:flex;flex-direction:column;gap:1px;margin:0;padding:0;list-style:none'],
  ['.ui-rows[aria-busy=true]>li>button', theme.placeholderFade],
  [
    '.ui-row',
    `display:flex;flex-direction:column;gap:.25rem;width:100%;padding:.5rem .625rem;border:0;border-radius:${theme.controlRadius};background:none;color:inherit;font:inherit;text-align:left`,
  ],
  ['button.ui-row', 'cursor:pointer'],
  ['button.ui-row:hover', `background:${theme.hoverSurface}`],
  ['.ui-row[aria-current=true]', `background:${theme.selectedSurface}`],
  ['.ui-load-more', 'align-self:center;margin:.25rem 0'],
]
