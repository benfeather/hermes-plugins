import { readFileSync, readdirSync } from 'node:fs'

import { expect, it } from 'vitest'

import { wikiStyles } from '../src/styles.ts'

const source = new URL('../src/', import.meta.url)
const components = readdirSync(source).filter((file) => file.endsWith('.tsx'))

// The Webapp compiles only the utility classes its own source uses, so a class the page names must
// be styled here
it.each(components)('styles every class %s names', (file) => {
  const markup = readFileSync(new URL(file, source), 'utf8')
  expect(markup, 'a class name is a string literal, so this test can see it').not.toMatch(
    /className=\{/u,
  )
  const names = [...markup.matchAll(/className="([^"]+)"/gu)].flatMap((match) =>
    (match[1] ?? '').split(' '),
  )
  for (const name of names) {
    expect(wikiStyles, `no rule styles ${name}`).toMatch(
      new RegExp(String.raw`\.${name}(?![\w-])`, 'u'),
    )
  }
})
