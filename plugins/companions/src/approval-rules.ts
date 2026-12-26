import { scopeRules, theme } from '@hermes-plugins/ui'
import type { StyleRule } from '@hermes-plugins/ui'

/** The class of the popup's box, which the Webapp mounts outside the page's root. */
export const APPROVAL_CLASS = 'companions-approval'

const rules: readonly StyleRule[] = [
  // The box has the focus only so that a key in flight presses no answer
  ['&:focus', 'outline:none'],
  ['p', 'margin:0;overflow-wrap:anywhere'],
  [
    'pre',
    `margin:0;max-height:12rem;overflow:auto;padding:.5rem .75rem;border:${theme.divider};` +
      `border-radius:${theme.controlRadius};font-family:monospace;font-size:${theme.bodySize};` +
      'white-space:pre-wrap;overflow-wrap:anywhere',
  ],
  ['ul', 'margin:0;padding:0 0 0 1rem'],
  [
    'dl',
    `margin:0;display:grid;grid-template-columns:auto minmax(0,1fr);gap:.25rem .75rem;font-size:${theme.metaSize}`,
  ],
  ['dt', `color:${theme.tertiaryText}`],
  ['dd', 'margin:0;overflow-wrap:anywhere'],
  ['.companions-approval-note', `color:${theme.tertiaryText};font-size:${theme.metaSize}`],
  [
    '.companions-approval-answers',
    'display:flex;flex-wrap:wrap;justify-content:flex-end;gap:.5rem',
  ],
]

/** The popup's stylesheet, scoped under its own box. */
export const approvalStyles = scopeRules(`.${APPROVAL_CLASS}`, rules)
