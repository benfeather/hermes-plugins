import { scopeRules, theme, uiStyles } from '@hermes-plugins/ui'
import type { StyleRule } from '@hermes-plugins/ui'

import { approvalStyles } from './approval-rules.ts'
import { clipsRules } from './settings/clips-rules.ts'
import { settingsRules } from './settings/settings-rules.ts'
import { speechRules } from './settings/speech-rules.ts'

const ROOT = '.companions'

const pageRules: readonly StyleRule[] = [
  ['&', 'position:relative;height:100%;min-height:0;overflow:hidden'],
  ['.companions-stage', 'position:absolute;inset:0;touch-action:none;cursor:grab'],
  ['.companions-stage:active', 'cursor:grabbing'],
  ['.companions-stage>canvas', 'display:block'],
  ['.companions-picker', 'position:absolute;top:.75rem;left:.75rem;z-index:1'],
  [
    '.companions-status',
    'position:absolute;inset:0;display:grid;place-items:center;pointer-events:none',
  ],
]

// What floats over the stage. The layer lets the pointer through to it, and each control takes it back
const chatRules: readonly StyleRule[] = [
  [
    '.companions-chat',
    'position:absolute;inset:0;padding:.75rem;display:grid;gap:.75rem;pointer-events:none;' +
      'grid-template:auto minmax(0,1fr)/minmax(0,1fr) auto;grid-template-areas:". tools" "foot side"',
  ],
  ['.companions-chat>*', 'pointer-events:auto'],
  ['.companions-tools', 'grid-area:tools;justify-self:end;display:flex;gap:.25rem'],
  [
    '.companions-surface',
    `border:${theme.divider};border-radius:.75rem;color:${theme.primaryText};` +
      'background:color-mix(in srgb,var(--portal-surface-elevated,var(--ui-bg-elevated)) 85%,transparent);backdrop-filter:blur(12px)',
  ],
  [
    '.companions-foot',
    'grid-area:foot;align-self:end;justify-self:center;width:100%;max-width:42rem;' +
      'display:flex;flex-direction:column;align-items:center;gap:.75rem;pointer-events:none',
  ],
  ['.companions-foot>*', 'pointer-events:auto'],
  [
    '.companions-subtitle',
    'padding:.5rem 1rem;text-align:center;font-size:1.125rem;line-height:1.5',
  ],
  ['.companions-error', 'padding:.25rem 1rem'],
  [
    '.companions-text-box',
    'width:100%;display:flex;align-items:flex-end;gap:.25rem;padding:.375rem',
  ],
  [
    '.companions-text-box textarea',
    'flex:1;min-height:0;max-height:10rem;padding:.375rem .5rem;border:0;background:none;box-shadow:none;' +
      'outline:none;resize:none;field-sizing:content',
  ],
  [
    '.companions-mic[data-status=recording]',
    `display:flex;border-radius:${theme.controlRadius};color:${theme.dangerText};background:${theme.selectedSurface}`,
  ],
  ['.companions-mic[data-status=recording] button', 'color:inherit'],
  ['.companions-text-box:focus-within', `border-color:${theme.brandText}`],
  [
    // Laid out from the end, so it opens on the latest entry and stays with it as a reply grows
    '.companions-transcript',
    'grid-area:side;width:20rem;overflow-y:auto;display:flex;flex-direction:column-reverse;' +
      `padding:.75rem;font-size:${theme.bodySize}`,
  ],
  [
    '.companions-transcript ol',
    'display:flex;flex-direction:column;gap:.75rem;margin:0 0 auto;padding:0',
  ],
  ['.companions-transcript li', 'list-style:none;min-width:0;overflow-wrap:anywhere'],
  [
    '.companions-user',
    `margin:0 0 0 2rem;padding:.375rem .75rem;border-radius:.75rem;white-space:pre-wrap;background:${theme.selectedSurface}`,
  ],
  [
    '.companions-tool',
    `margin:0;display:flex;align-items:center;gap:.375rem;color:${theme.tertiaryText};font-size:${theme.metaSize}`,
  ],
  ['.companions-nothing-said', `margin:auto;color:${theme.tertiaryText}`],
]

// The dots take their room whether or not they show, so the text never moves as they come and go
const thinkingRules: readonly StyleRule[] = [
  [
    '.companions-thinking',
    'flex:none;align-self:center;display:flex;justify-content:center;width:2rem',
  ],
  ['.companions-thinking-dots', 'display:flex;gap:.2rem'],
  [
    '.companions-thinking-dots i',
    `width:.375rem;height:.375rem;border-radius:50%;background:${theme.brandText}`,
  ],
  // Read out, and not drawn
  [
    '.companions-unseen',
    'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)',
  ],
]

const thinkingMotionRules: readonly StyleRule[] = [
  ['.companions-thinking-dots i', 'animation:companions-thinking 1.2s ease-in-out infinite'],
  ['.companions-thinking-dots i:nth-child(2)', 'animation-delay:.2s'],
  ['.companions-thinking-dots i:nth-child(3)', 'animation-delay:.4s'],
]

// Its steps are no selectors to scope under the root
const thinkingKeyframes =
  '@keyframes companions-thinking{0%,60%,100%{opacity:.35;transform:none}30%{opacity:1;transform:translateY(-.25rem)}}'

/** The page's stylesheet: the library's, then the page's own rules, all scoped under its root. */
export const companionsStyles = [
  uiStyles(ROOT),
  scopeRules(ROOT, [...pageRules, ...chatRules, ...settingsRules]),
  scopeRules(ROOT, speechRules),
  scopeRules(ROOT, clipsRules),
  scopeRules(ROOT, thinkingRules),
  scopeRules(ROOT, thinkingMotionRules, '@media (prefers-reduced-motion:no-preference)'),
  thinkingKeyframes,
  approvalStyles,
].join('\n')
