import { scopeRules, uiStyles } from '@hermes-plugins/ui'
import type { StyleRule } from '@hermes-plugins/ui'

const ROOT = '.companions'

const pageRules: readonly StyleRule[] = [
  ['&', 'position:relative;height:100%;min-height:0;overflow:hidden'],
  ['.companions-stage', 'position:absolute;inset:0;touch-action:none;cursor:grab'],
  ['.companions-stage:active', 'cursor:grabbing'],
  ['.companions-stage>canvas', 'display:block'],
  ['.companions-picker', 'position:absolute;top:.75rem;left:.75rem'],
  [
    '.companions-status',
    'position:absolute;inset:0;display:grid;place-items:center;pointer-events:none',
  ],
]

/** The page's stylesheet: the library's, then the page's own rules, all scoped under its root. */
export const companionsStyles = [uiStyles(ROOT), scopeRules(ROOT, pageRules)].join('\n')
