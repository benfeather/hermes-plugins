import type { StyleRule } from './styles.ts'

/** The Markdown renderer's rules, following the Webapp's chat messages. */
export const markdownRules: readonly StyleRule[] = [
  ['.ui-markdown', 'overflow-wrap:anywhere;line-height:1.5'],
  ['.ui-markdown>*>:first-child', 'margin-top:0'],
  [
    '.ui-markdown :is(h1,h2,h3,h4,h5,h6)',
    'margin:1rem 0 .375rem;color:var(--portal-text-primary,var(--ui-text-primary));font-size:var(--portal-type-body-size,.875rem);font-weight:var(--portal-weight-semibold,600);line-height:1.4',
  ],
  ['.ui-markdown :is(p,ul,ol)', 'margin:0 0 .5rem'],
  ['.ui-markdown p', 'white-space:pre-line'],
  ['.ui-markdown :is(ul,ol)', 'padding-inline-start:1.25rem'],
  ['.ui-markdown ul', 'list-style:disc'],
  ['.ui-markdown ol', 'list-style:decimal'],
  ['.ui-markdown li+li', 'margin-top:.25rem'],
  [
    '.ui-markdown a',
    'color:var(--portal-text-brand,var(--ui-accent));text-decoration:underline;text-underline-offset:.2em',
  ],
]
