import { scopeRules, theme } from '@hermes-plugins/ui'
import type { StyleRule } from '@hermes-plugins/ui'

/** The class of the card's box, which the Webapp mounts outside the page's root. */
export const APP_CONNECTION_CLASS = 'companions-app-connection'

const rules: readonly StyleRule[] = [
  ['&:focus', 'outline:none'],
  ['p', 'margin:0;overflow-wrap:anywhere'],
  [
    '.companions-app-connection-apps',
    'list-style:none;margin:0;padding:0;max-height:24rem;overflow:auto;display:grid;gap:.75rem',
  ],
  ['.companions-app-connection-apps>li', 'display:grid;gap:.5rem;min-width:0'],
  ['.companions-app-connection-apps>li+li', `padding-top:.75rem;border-top:${theme.divider}`],
  ['form', 'display:grid;gap:.5rem;min-width:0'],
  ['.companions-app-connection-head', 'display:flex;flex-wrap:wrap;align-items:center;gap:.5rem'],
  ['h3', `margin:0 auto 0 0;font-size:${theme.bodySize};font-weight:600;overflow-wrap:anywhere`],
  ['[role=status]', `color:${theme.tertiaryText};font-size:${theme.metaSize}`],
  [
    '[data-state=failed] [role=status],[data-state=expired] [role=status]',
    `color:${theme.dangerText}`,
  ],
  [
    'dl',
    `margin:0;display:grid;grid-template-columns:auto minmax(0,1fr);gap:.25rem .75rem;font-size:${theme.metaSize}`,
  ],
  ['dt', `color:${theme.tertiaryText}`],
  ['dd', 'margin:0;max-height:8rem;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere'],
  ['label', `display:grid;gap:.25rem;font-size:${theme.metaSize}`],
  [
    'a',
    `padding:.25rem .75rem;border:${theme.divider};border-radius:${theme.controlRadius};` +
      `color:${theme.brandText};font-size:${theme.bodySize};text-decoration:none`,
  ],
  [
    '.companions-app-connection-buttons',
    'display:flex;flex-wrap:wrap;justify-content:flex-end;gap:.5rem',
  ],
]

/** The card's stylesheet, scoped under its own box. */
export const appConnectionStyles = scopeRules(`.${APP_CONNECTION_CLASS}`, rules)
