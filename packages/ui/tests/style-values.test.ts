import { expect, it } from 'vitest'

import { uiStyles } from '@hermes-plugins/ui'

// Colours and fonts follow the Webapp's theme, so they come from its variables, with a literal
// only as a variable's fallback. A font size may be a literal where the Webapp has no variable for it,
// as for Streamdown's heading scale
const themed =
  /^(?:color|background(?:-color)?|border(?:-[a-z]+)?-color|outline-color|text-decoration-color|fill|stroke|font(?:-family|-size|-weight)?)$/u
const keyword = /^(?:inherit|currentcolor|transparent|none|color-mix\(in|srgb|\d+%|\))$/iu
const size = /^[\d.]+rem$/u
const variable = /var\(--([\w-]+)/gu
const webappVariable = /^(?:portal|ui)-/u

const declarations = [...uiStyles('.root').matchAll(/\{([^}]*)\}/gu)].flatMap((rule) =>
  (rule[1] ?? '').split(';').map((declaration) => {
    const [property = '', ...value] = declaration.split(':')
    return { property: property.trim(), value: value.join(':').trim() }
  }),
)

function withoutVariables(value: string): string {
  let rest = value
  for (let previous = ''; previous !== rest;) {
    previous = rest
    rest = rest.replaceAll(/var\([^()]*\)/gu, '')
  }
  return rest
}

it('reads only the Webapp’s --portal-* and --ui-* variables', () => {
  const names = declarations.flatMap(({ value }) => [...value.matchAll(variable)].map((m) => m[1]))
  expect(names.filter((name) => !webappVariable.test(name ?? ''))).toEqual([])
})

it('takes every colour and font value from a variable', () => {
  const literal = declarations.filter(
    ({ property, value }) =>
      themed.test(property) &&
      !(property === 'font-size' && size.test(value)) &&
      withoutVariables(value)
        .split(/[\s,]+/u)
        .some((word) => word !== '' && !keyword.test(word)),
  )
  expect(literal).toEqual([])
})
