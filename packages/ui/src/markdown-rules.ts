import type { StyleRule } from './styles.ts'
import { theme } from './theme.ts'

const brand = theme.brandText
const semibold = `font-weight:${theme.semiboldWeight}`

// Streamdown's default type scale, as Tailwind's text-3xl down to text-sm; the Webapp has no variables for it
const h1 = 'font-size:1.875rem;line-height:2.25rem'
const headings: readonly StyleRule[] = [
  ['h1', h1],
  ['h2', 'font-size:1.5rem;line-height:2rem'],
  ['h3', 'font-size:1.25rem;line-height:1.75rem'],
  ['h4', 'font-size:1.125rem;line-height:1.75rem'],
  ['h5', 'font-size:1rem;line-height:1.5rem'],
  ['h6', `font-size:${theme.bodySize};line-height:1.25rem`],
]

/** The Markdown rules: Streamdown's default look, which the Webapp's CSS never compiles, in the
 * Webapp's theme. */
export const markdownRules: readonly StyleRule[] = [
  ['.ui-markdown', `color:${theme.primaryText};font-size:${theme.bodySize};line-height:1.25rem`],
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
  ['.ui-markdown blockquote', `padding-left:1rem;color:${theme.tertiaryText};font-style:italic`],
  [
    '.ui-markdown :not(pre)>code',
    `padding:.125rem .375rem;border-radius:.25rem;font-family:var(--portal-font-mono,monospace);font-size:${theme.bodySize}`,
  ],
  ['.ui-markdown :is(th,td)', `padding:.5rem 1rem;font-size:${theme.bodySize}`],
  ['.ui-markdown th', `text-align:left;white-space:nowrap;${semibold}`],
  [
    '.ui-markdown-link',
    `color:${brand};text-decoration:underline 1px color-mix(in srgb,currentColor 45%,transparent);text-underline-offset:.2em;overflow-wrap:anywhere;box-decoration-break:clone`,
  ],
  // A link that opens in the page is a button, drawn as the text link it reads as
  [
    'button.ui-markdown-link',
    'appearance:none;display:inline;padding:0;border:0;background:none;font:inherit;text-align:left;cursor:pointer',
  ],
  [
    '.ui-markdown-link:hover',
    `color:color-mix(in srgb,${brand} 65%,var(--ui-base));text-decoration-color:currentColor;text-decoration-thickness:2px`,
  ],
]
