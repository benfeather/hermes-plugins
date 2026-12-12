import type { StyleRule } from './styles.ts'

const brand = 'var(--portal-text-brand,var(--ui-accent))'
const semibold = 'font-weight:var(--portal-weight-semibold,600)'

// Streamdown's default type scale, as Tailwind's text-3xl down to text-sm; the Webapp has no variables for it
const h1 = 'font-size:1.875rem;line-height:2.25rem'
const headings: readonly StyleRule[] = [
  ['h1', h1],
  ['h2', 'font-size:1.5rem;line-height:2rem'],
  ['h3', 'font-size:1.25rem;line-height:1.75rem'],
  ['h4', 'font-size:1.125rem;line-height:1.75rem'],
  ['h5', 'font-size:1rem;line-height:1.5rem'],
  ['h6', 'font-size:var(--portal-type-body-size,.875rem);line-height:1.25rem'],
]

/** The Markdown renderer's rules: the text of Streamdown's default look, its tables, code blocks
 * and rules keeping Streamdown's own frames, and links that follow the Webapp's chat links. */
export const markdownRules: readonly StyleRule[] = [
  [
    '.ui-markdown',
    'color:var(--portal-text-primary,var(--ui-text-primary));font-size:var(--portal-type-body-size,.875rem);line-height:1.25rem',
  ],
  ['.ui-markdown>*>*', 'margin-block:0 1rem'],
  ['.ui-markdown :is(h1,h2,h3,h4,h5,h6)', `margin-block:1.5rem .5rem;${semibold}`],
  ...headings.map(([level, declarations]): StyleRule => [`.ui-markdown ${level}`, declarations]),
  // The portal shell types each h1 on a page surface as the page title; Streamdown's attribute
  // matches that rule's weight, and the plugin's sheet comes later, so a note's h1 stays a heading
  [
    '.ui-markdown h1[data-streamdown]',
    `font-family:var(--portal-font-body,inherit);${h1};letter-spacing:0;${semibold}`,
  ],
  ['.ui-markdown hr', 'margin-block:1.5rem'],
  ['.ui-markdown>*>:first-child', 'margin-top:0'],
  ['.ui-markdown>*>:last-child', 'margin-bottom:0'],
  // Streamdown's list-inside, [li_&]:pl-6 and [&>p]:inline, which the Webapp's CSS never compiles
  ['.ui-markdown :is(ul,ol)', 'padding:0;list-style-position:inside'],
  ['.ui-markdown li :is(ul,ol)', 'padding-left:1.5rem'],
  ['.ui-markdown li>p', 'display:inline'],
  ['.ui-markdown ul', 'list-style-type:disc'],
  ['.ui-markdown ol', 'list-style-type:decimal'],
  ['.ui-markdown li', 'padding-block:.25rem'],
  ['.ui-markdown strong', semibold],
  [
    '.ui-markdown blockquote',
    'padding-left:1rem;color:var(--portal-text-tertiary,var(--ui-text-tertiary));font-style:italic',
  ],
  [
    '.ui-markdown :not(pre)>code',
    'padding:.125rem .375rem;border-radius:.25rem;font-family:var(--portal-font-mono,monospace);font-size:var(--portal-type-body-size,.875rem)',
  ],
  ['.ui-markdown :is(th,td)', 'padding:.5rem 1rem;font-size:var(--portal-type-body-size,.875rem)'],
  ['.ui-markdown th', `text-align:left;white-space:nowrap;${semibold}`],
  [
    '.ui-markdown-link',
    `color:${brand};text-decoration:underline 1px color-mix(in srgb,currentColor 45%,transparent);text-underline-offset:.2em;overflow-wrap:anywhere;box-decoration-break:clone`,
  ],
  [
    '.ui-markdown-link:hover',
    `color:color-mix(in srgb,${brand} 65%,var(--ui-base));text-decoration-color:currentColor;text-decoration-thickness:2px`,
  ],
]
