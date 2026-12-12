// @vitest-environment happy-dom
import { expect, it } from 'vitest'

import { uiStyles } from '@hermes-plugins/ui'
import { markdownLook } from '@hermes-plugins/ui/testing/markdown-look'

import { wikiStyles } from '../src/styles.ts'

// Red when a page rule restyles a note's text, as honcho-browser's own heading sizes did before the
// library took over the Markdown look, so the two pages' notes would read differently
it("leaves Markdown text as the library's styles draw it", () => {
  expect(markdownLook('wiki-browser', wikiStyles)).toEqual(
    markdownLook('wiki-browser', uiStyles('.wiki-browser')),
  )
})
