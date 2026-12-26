import { theme } from '@hermes-plugins/ui'
import type { StyleRule } from '@hermes-plugins/ui'

/** The rules of the settings drawer's clips section. */
export const clipsRules: readonly StyleRule[] = [
  [
    '.companions-clips',
    'margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:.5rem',
  ],
  ['.companions-clip', 'display:flex;flex-wrap:wrap;align-items:center;gap:.25rem'],
  ['.companions-clip .ui-field-label', 'white-space:nowrap'],
  ['.companions-clip input', 'flex:1;min-width:8rem'],
  [
    '.companions-clips>li',
    `display:grid;gap:.25rem;padding-bottom:.5rem;border-bottom:${theme.divider}`,
  ],
  ['.companions-new-clip', 'display:flex;flex-direction:column;gap:.5rem'],
]
