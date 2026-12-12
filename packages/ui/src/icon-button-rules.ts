import type { StyleRule } from './styles.ts'
import { theme } from './theme.ts'

/** The icon button's rules, and the dot a filter toggle shows while its closed panel holds a
 * filter. */
export const iconButtonRules: readonly StyleRule[] = [
  ['.ui-icon-button', 'position:relative;flex:none'],
  [
    '.ui-filter-dot',
    `position:absolute;top:.25rem;right:.25rem;width:.375rem;height:.375rem;border-radius:50%;background:${theme.brandText}`,
  ],
]
