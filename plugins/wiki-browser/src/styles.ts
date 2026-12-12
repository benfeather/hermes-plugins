import { scopeRules, theme, uiStyles } from '@hermes-plugins/ui'
import type { StyleRule } from '@hermes-plugins/ui'

const ROOT = '.wiki-browser'

const pageRules: readonly StyleRule[] = [
  [
    '&',
    `display:flex;flex-direction:column;height:100%;min-height:0;font-size:${theme.bodySize};line-height:1.25rem`,
  ],
  ['.wiki-browser-body', 'display:flex;flex-direction:column;flex:1;min-height:0'],
  ['.wiki-browser-body>.ui-status', 'padding-inline:1rem'],
  [
    '.wiki-browser-setup',
    'align-self:center;width:100%;max-width:40rem;margin-block:auto;padding:2rem 1rem;overflow:auto',
  ],
  [
    '.wiki-browser-setup-title',
    `margin:0 0 .25rem;font-size:1rem;line-height:1.5rem;font-weight:${theme.semiboldWeight}`,
  ],
  ['.wiki-browser-muted', `margin:0;color:${theme.tertiaryText}`],
  ['.wiki-browser-setup-path', `overflow-wrap:anywhere;color:${theme.secondaryText}`],
  [
    '.wiki-browser-setup-steps',
    `display:flex;flex-direction:column;gap:.75rem;margin:1rem 0 0;padding-left:1.25rem;color:${theme.secondaryText}`,
  ],
  ['.wiki-browser-setup-text', 'margin:0'],
  [
    '.wiki-browser-setup-command',
    `margin:.375rem 0 0;padding:.5rem .75rem;border:${theme.divider};border-radius:.25rem;background:${theme.hoverSurface};color:${theme.primaryText};font-size:.8125rem;white-space:pre-wrap;overflow-wrap:anywhere;user-select:all`,
  ],
  ['.wiki-browser-file', 'overflow-wrap:anywhere'],
  [
    '.wiki-browser-note-bar',
    `display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.5rem;margin-bottom:1rem;padding-bottom:.75rem;border-bottom:${theme.divider}`,
  ],
  ['.wiki-browser-path', `color:${theme.tertiaryText};word-break:break-all`],
]

/** The page's stylesheet: the library's, then the page's own rules, all scoped under its root. The
 * Webapp's compiled CSS holds only the utility classes its own source uses. */
export const wikiStyles = `${uiStyles(ROOT)}\n${scopeRules(ROOT, pageRules)}`
