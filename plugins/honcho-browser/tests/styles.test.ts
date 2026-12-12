import { readFileSync, readdirSync } from 'node:fs'

import { expect, it } from 'vitest'

import { foreignVariables, literalThemeValues } from '@hermes-plugins/ui/testing/style-values'

import { memoryStyles } from '../src/styles.ts'

const source = new URL('../src/', import.meta.url)
const components = readdirSync(source).filter((file) => file.endsWith('.tsx'))

// The Webapp compiles only the utility classes its own source uses, and may rename the internal
// tab classes the page borrows, so every class the page names has a rule here
it.each(components)('styles every class %s names', (file) => {
  const markup = readFileSync(new URL(file, source), 'utf8')
  expect(markup, 'a class name is a string literal, so this test can see it').not.toMatch(
    /className=\{/u,
  )
  const names = [...markup.matchAll(/className="([^"]+)"/gu)].flatMap((match) =>
    (match[1] ?? '').split(' '),
  )
  for (const name of names) {
    expect(memoryStyles, `no rule styles ${name}`).toMatch(
      new RegExp(String.raw`\.${name}(?![\w-])`, 'u'),
    )
  }
})

// The Webapp zeroes the side borders of every `aside` in its layout, which hides the dividers
it.each(components)('%s draws no divider on an aside', (file) => {
  expect(readFileSync(new URL(file, source), 'utf8')).not.toMatch(/<aside[\s>]/u)
})

// Colours come from the Webapp's theme variables, so the page follows its light and dark themes
it('names no colour of its own', () => {
  expect(memoryStyles).not.toMatch(/#[\da-f]{3,8}\b/iu)
  expect(memoryStyles).not.toMatch(/\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/iu)
})

// The page follows the Webapp's light and dark themes only through its variables
it('reads only the Webapp’s --portal-* and --ui-* variables', () => {
  expect(foreignVariables(memoryStyles)).toEqual([])
})

it('takes every colour and font value from a variable', () => {
  expect(literalThemeValues(memoryStyles)).toEqual([])
})
