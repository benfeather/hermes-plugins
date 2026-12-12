import type { StyleRule } from './styles.ts'

const divider = 'var(--portal-stroke-divider,var(--ui-stroke-secondary))'

/** The page tabs' rules, as fallbacks: the Webapp styles its page tabs itself, so these apply only
 * where its own rules are missing, keeping the tabs usable if a Webapp update renames them. */
export const pageTabsRules: readonly StyleRule[] = [
  ['.portal-page-tabs', `display:flex;border-bottom:1px solid ${divider}`, 'fallback'],
  ['.portal-page-tabs-list', 'display:flex;gap:1.5rem', 'fallback'],
  [
    '.portal-page-tabs-list>[role=tab]',
    'height:3rem;padding:0;border:0;border-bottom:2px solid transparent;margin-bottom:-1px;background:none;color:var(--portal-tab-ink,var(--ui-text-secondary));font:inherit;cursor:pointer',
    'fallback',
  ],
  [
    '.portal-page-tabs-list>[aria-selected=true]',
    'border-bottom-color:currentColor;color:var(--portal-tab-ink-active,var(--ui-text-primary));font-weight:var(--portal-weight-medium,500)',
    'fallback',
  ],
  ['.portal-page-tab-content', 'display:inline-flex;gap:.375rem', 'fallback'],
  ['.portal-page-tab-label', 'white-space:nowrap', 'fallback'],
]
