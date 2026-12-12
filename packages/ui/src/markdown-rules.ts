import type { StyleRule } from './styles.ts'

const brand = 'var(--portal-text-brand,var(--ui-accent))'

/** The Markdown renderer's rules: its links follow the Webapp's chat links. */
export const markdownRules: readonly StyleRule[] = [
  [
    '.ui-markdown-link',
    `color:${brand};text-decoration:underline 1px color-mix(in srgb,currentColor 45%,transparent);text-underline-offset:.2em;overflow-wrap:anywhere;box-decoration-break:clone`,
  ],
  [
    '.ui-markdown-link:hover',
    `color:color-mix(in srgb,${brand} 65%,var(--ui-base));text-decoration-color:currentColor;text-decoration-thickness:2px`,
  ],
]
