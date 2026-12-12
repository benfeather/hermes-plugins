import type { StyleRule } from './styles.ts'
import { theme } from './theme.ts'

/** The states' rules: a status line, red when it is urgent, and the faded placeholder lines shaped
 * like a title and its metadata. */
export const statesRules: readonly StyleRule[] = [
  ['.ui-status', 'margin:0;padding:1rem 0'],
  ['.ui-status[data-tone=danger]', `color:${theme.dangerText}`],
  [
    '.ui-placeholder',
    `display:flex;flex-direction:column;gap:1.25rem;max-width:56rem;${theme.placeholderFade}`,
  ],
  ['.ui-skeleton-title', 'height:.875rem;width:70%;margin-block:.0625rem'],
  ['.ui-skeleton-meta', 'height:.625rem;width:55%;margin-block:.0625rem'],
]
