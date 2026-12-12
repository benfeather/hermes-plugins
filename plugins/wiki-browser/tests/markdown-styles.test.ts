// @vitest-environment happy-dom
import { expect, it } from 'vitest'

import { uiStyles } from '@hermes-plugins/ui'
import { markdownLook } from '@hermes-plugins/ui/testing/markdown-look'

import { wikiStyles } from '../src/styles.ts'

// The library owns how Markdown text looks, so the page's own rules leave it as the library draws it
it("leaves Markdown text as the library's styles draw it", () => {
  expect(markdownLook('wiki-browser', wikiStyles)).toEqual(
    markdownLook('wiki-browser', uiStyles('.wiki-browser')),
  )
})
