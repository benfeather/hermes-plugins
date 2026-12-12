import { NARROW_PAGE, scopeRules, theme, uiStyles } from '@hermes-plugins/ui'
import type { StyleRule } from '@hermes-plugins/ui'

const ROOT = '.honcho-browser'

const meta = `color:${theme.tertiaryText};font-size:${theme.metaSize}`
const twoLines =
  'display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2'

const pageRules: readonly StyleRule[] = [
  [
    '&',
    `display:flex;flex-direction:column;height:100%;min-height:0;color:${theme.primaryText};font-size:${theme.bodySize}`,
  ],
  ['.honcho-browser-scope', 'display:flex;flex-wrap:wrap;align-items:center;gap:.75rem'],
  ['.honcho-browser-body', 'flex:1;min-height:0;overflow:auto'],
  ['.honcho-browser-row-head', 'display:flex;align-items:baseline;gap:.5rem;min-width:0'],
  [
    '.honcho-browser-row-title',
    `min-width:0;overflow:hidden;font-weight:${theme.semiboldWeight};text-overflow:ellipsis;white-space:nowrap`,
  ],
  ['.honcho-browser-row-meta', `overflow-wrap:anywhere;${meta}`],
  ['.honcho-browser-row-date', `flex:none;margin-left:auto;${meta};white-space:nowrap`],
  [
    '.honcho-browser-row-summary',
    `${twoLines};color:${theme.secondaryText};font-size:${theme.metaSize}`,
  ],
  ['.honcho-browser-row-content', `${twoLines};overflow-wrap:anywhere`],
  [
    '.honcho-browser-badge',
    `flex:none;padding:0 .375rem;border-radius:${theme.controlRadius};background:${theme.selectedSurface};color:${theme.secondaryText};font-size:${theme.metaSize}`,
  ],
  ['.honcho-browser-session', 'display:flex;flex-direction:column;gap:1.25rem'],
  ['.honcho-browser-session[aria-busy=true]', theme.placeholderFade],
  ['.honcho-browser-title', `margin:0;font-size:1.125rem;font-weight:${theme.mediumWeight}`],
  ['.honcho-browser-block', 'display:flex;flex-direction:column;gap:.375rem'],
  [
    '.honcho-browser-heading',
    `margin:0;color:${theme.secondaryText};font-size:${theme.metaSize};font-weight:${theme.mediumWeight};text-transform:uppercase;letter-spacing:.04em`,
  ],
  [
    '.honcho-browser-facts',
    'display:flex;flex-direction:column;gap:.25rem;margin:0;padding-inline-start:1.25rem;list-style:disc',
  ],
  ['.honcho-browser-text', 'margin:0;white-space:pre-wrap;overflow-wrap:anywhere'],
  [
    '.honcho-browser-members',
    'display:flex;flex-wrap:wrap;gap:.5rem;margin:0;padding:0;list-style:none',
  ],
  ['.honcho-browser-messages', 'display:flex;flex-direction:column;gap:.25rem'],
  [
    '.honcho-browser-message',
    `display:flex;flex-direction:column;gap:.25rem;padding:.5rem .625rem;border-radius:${theme.controlRadius}`,
  ],
  ['.honcho-browser-message[aria-current=true]', `background:${theme.selectedSurface}`],
  ['.honcho-browser-open', 'align-self:flex-start'],
  ['.honcho-browser-premises', `margin-left:1rem;padding-left:.5rem;border-left:${theme.divider}`],
  ['.honcho-browser-search-page', 'display:flex;flex-direction:column;height:100%;min-height:0'],
  ['.honcho-browser-search-bar', `flex:none;padding:.75rem 1rem;border-bottom:${theme.divider}`],
  ['.honcho-browser-search-row', 'display:flex;align-items:flex-start;gap:.5rem'],
  ['.honcho-browser-search-row>.ui-filter-bar', 'flex:1'],
  // The panel keeps a sidebar's width, as on the other tabs, under the wider search box
  ['.honcho-browser-search-row .ui-filter-panel', 'max-width:22rem'],
  ['.honcho-browser-search-results', 'flex:1;min-height:0;overflow:auto;padding:.75rem 1rem'],
  [
    '.honcho-browser-search-results>.ui-content-column',
    'display:flex;flex-direction:column;gap:.75rem',
  ],
  ['.honcho-browser-search-row>button[aria-pressed=true]', `background:${theme.selectedSurface}`],
  ['.honcho-browser-searching', `margin:0;padding:1rem 0;color:${theme.tertiaryText}`],
  ['.honcho-browser-results', 'width:100%;border-collapse:collapse'],
  ['.honcho-browser-results[aria-busy=true]', theme.placeholderFade],
  [
    '.honcho-browser-results th',
    `padding:.375rem .625rem;border-bottom:${theme.divider};${meta};font-weight:${theme.mediumWeight};text-align:left`,
  ],
  ['.honcho-browser-results td', 'padding:.5rem .625rem;vertical-align:top'],
  ['.honcho-browser-results tbody tr', 'cursor:pointer'],
  ['.honcho-browser-results tbody tr:hover', `background:${theme.hoverSurface}`],
  [
    '.honcho-browser-results mark',
    `border-radius:2px;background:${theme.selectedSurface};color:inherit;font-weight:${theme.semiboldWeight}`,
  ],
  ['.honcho-browser-results-date', `${meta};white-space:nowrap`],
  ['.honcho-browser-results-session', 'max-width:16rem;overflow-wrap:anywhere'],
]

// A narrow page puts the scope's two pickers side by side under their labels across the bar, lets
// a detail's head wrap, and stacks each search result as a card: its meta line over its message
const narrowRules: readonly StyleRule[] = [
  ['.ui-top-bar-controls', 'flex:1 1 100%;flex-wrap:nowrap;align-items:flex-end'],
  [
    '.honcho-browser-scope',
    'display:grid;flex:1;min-width:0;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5rem',
  ],
  ['.honcho-browser-scope .ui-picker', 'flex-direction:column;align-items:stretch;gap:.25rem'],
  ['.honcho-browser-scope .ui-picker-trigger', 'min-width:0;max-width:none'],
  ['.ui-detail .honcho-browser-row-head', 'flex-wrap:wrap'],
  ['.honcho-browser-search-row .ui-filter-panel', 'max-width:none'],
  ['.honcho-browser-results', 'display:block'],
  ['.honcho-browser-results thead', 'display:none'],
  ['.honcho-browser-results tbody', 'display:block'],
  [
    '.honcho-browser-results tr',
    `display:flex;flex-wrap:wrap;gap:.125rem .5rem;padding:.5rem 0;border-bottom:${theme.divider}`,
  ],
  ['.honcho-browser-results td', 'padding:0'],
  ['.honcho-browser-results td:nth-child(2)', meta],
  [
    '.honcho-browser-results .honcho-browser-results-session',
    `flex:1;min-width:0;max-width:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;${meta}`,
  ],
  ['.honcho-browser-results .honcho-browser-text', 'flex:1 1 100%'],
]

/** The page's stylesheet: the library's, then the page's own rules, all scoped under its root. */
export const memoryStyles = [
  uiStyles(ROOT),
  scopeRules(ROOT, pageRules),
  scopeRules(ROOT, narrowRules, NARROW_PAGE),
].join('\n')
