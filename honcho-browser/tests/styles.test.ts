import { readFileSync, readdirSync } from 'node:fs'

import { expect, it } from 'vitest'

import { memoryStyles } from '../src/styles.ts'

const source = new URL('../src/', import.meta.url)
const components = readdirSync(source).filter((file) => file.endsWith('.tsx'))

// The Webapp compiles only the utility classes its own source uses, and may rename the internal
// header and tab classes the page borrows, so every class the page names has a rule here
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
