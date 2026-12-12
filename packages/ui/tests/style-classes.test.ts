import { readdirSync, readFileSync } from 'node:fs'

import { expect, it } from 'vitest'

import { uiStyles } from '@hermes-plugins/ui'

const source = new URL('../src/', import.meta.url)
const components = readdirSync(source).filter((file) => file.endsWith('.tsx'))

// A plugin's page gets only the rules uiStyles returns, so every class a component names has one
it.each(components)('styles every class %s names', (file) => {
  const markup = readFileSync(new URL(file, source), 'utf8')
  const names = [...markup.matchAll(/className="([^"]+)"/gu)].flatMap((match) =>
    (match[1] ?? '').split(' '),
  )
  for (const name of names) {
    expect(uiStyles('.a'), `no rule styles ${name}`).toMatch(
      new RegExp(String.raw`\.${name}(?![\w-])`, 'u'),
    )
  }
})
