import { scopeRules, theme } from '@hermes-plugins/ui'
import type { StyleRule } from '@hermes-plugins/ui'

/** The class of the popup's box, which the Webapp mounts outside the page's root. */
export const QUESTION_CLASS = 'companions-question'

const rules: readonly StyleRule[] = [
  ['&:focus', 'outline:none'],
  ['h2', 'white-space:pre-wrap;overflow-wrap:anywhere;max-height:12rem;overflow:auto'],
  ['form', 'display:grid;gap:.75rem;min-width:0'],
  ['.companions-question-choices', 'display:grid;gap:.375rem;max-height:18rem;overflow:auto'],
  // The Webapp's buttons keep their text on one line, which an answer may not fit
  [
    '.companions-question-choices button',
    'justify-content:flex-start;text-align:start;white-space:pre-wrap;overflow-wrap:anywhere;flex-shrink:1',
  ],
  [
    'label',
    `display:flex;align-items:baseline;gap:.5rem;font-size:${theme.bodySize};overflow-wrap:anywhere;cursor:pointer`,
  ],
  [
    'textarea',
    `width:100%;max-height:10rem;padding:.375rem .5rem;border:${theme.divider};` +
      `border-radius:${theme.controlRadius};background:none;font-size:${theme.bodySize};` +
      'resize:none;field-sizing:content',
  ],
  [
    '.companions-question-foot',
    'display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:.5rem',
  ],
  [
    '[role=timer]',
    `margin-inline-end:auto;color:${theme.tertiaryText};font-size:${theme.metaSize}`,
  ],
]

/** The popup's stylesheet, scoped under its own box. */
export const questionStyles = scopeRules(`.${QUESTION_CLASS}`, rules)
