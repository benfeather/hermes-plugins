import { theme } from '@hermes-plugins/ui'
import type { StyleRule } from '@hermes-plugins/ui'

/** The rules of the settings drawer, and of the backdrop it sets. */
export const settingsRules: readonly StyleRule[] = [
  [
    '.companions-backdrop',
    'position:absolute;inset:0;width:100%;height:100%;max-width:none;object-fit:cover',
  ],
  [
    // A column from below the picker to above the text box, which lets the pointer through to the stage
    '.companions-configure',
    'position:absolute;top:3.25rem;bottom:5rem;left:.75rem;z-index:1;width:min(20rem,100% - 1.5rem);' +
      'pointer-events:none;display:flex;flex-direction:column;align-items:flex-start;gap:.5rem',
  ],
  ['.companions-configure>*', 'pointer-events:auto'],
  [
    '.companions-settings',
    'width:100%;min-height:0;overflow-y:auto;padding:.75rem;display:flex;' +
      `flex-direction:column;gap:1rem;font-size:${theme.bodySize}`,
  ],
  [
    '.companions-settings section',
    'display:flex;flex-direction:column;gap:.5rem;min-width:0;overflow-wrap:anywhere',
  ],
  [
    '.companions-settings h2',
    `margin:0;font-size:${theme.bodySize};font-weight:${theme.semiboldWeight}`,
  ],
  ['.companions-settings p', `margin:0;color:${theme.secondaryText}`],
  ['.companions-settings .ui-status[data-tone=danger]', `color:${theme.dangerText}`],
  ['.companions-settings dl', 'margin:0;display:grid;gap:.25rem'],
  [
    '.companions-settings dl>div',
    'display:grid;grid-template-columns:8rem minmax(0,1fr);gap:.5rem',
  ],
  ['.companions-settings dt', `color:${theme.tertiaryText}`],
  ['.companions-settings dd', 'margin:0'],
  ['.companions-file-control', 'display:flex;flex-wrap:wrap;gap:.25rem'],
]
