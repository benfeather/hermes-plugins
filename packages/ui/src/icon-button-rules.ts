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

/** An icon button under a finger: a square touch target. The Webapp's own rule widens only its
 * icon-sized buttons, and these are small ones. */
export const iconButtonTouchRules: readonly StyleRule[] = [
  ['.ui-icon-button', `min-width:${theme.touchTarget};min-height:${theme.touchTarget}`],
]
