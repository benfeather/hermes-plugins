// @vitest-environment happy-dom
import { expect, it } from 'vitest'

import { uiStyles } from '@hermes-plugins/ui'
import { markdownLook } from '@hermes-plugins/ui/testing/markdown-look'

import { memoryStyles } from '../src/styles.ts'

it("leaves Markdown text as the library's styles draw it", () => {
  expect(markdownLook('honcho-browser', memoryStyles)).toEqual(
    markdownLook('honcho-browser', uiStyles('.honcho-browser')),
  )
})
