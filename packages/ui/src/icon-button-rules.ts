import type { StyleRule } from './styles.ts'

/** The icon buttons' rules: the filter toggle's dot sits on the glyph's top right. */
export const iconButtonRules: readonly StyleRule[] = [
  ['.ui-icon-button', 'position:relative;flex:none'],
  [
    '.ui-filter-dot',
    'position:absolute;top:.25rem;right:.25rem;width:.375rem;height:.375rem;border-radius:50%;background:var(--portal-text-brand,var(--ui-accent))',
  ],
]
