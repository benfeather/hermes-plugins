// A font size may be a literal where the Webapp has no variable for it, as for Streamdown's
// heading scale
const themed =
  /^(?:color|background(?:-color)?|border(?:-[a-z]+)?-color|outline-color|text-decoration-color|fill|stroke|font(?:-family|-size|-weight)?)$/u
const keyword = /^(?:inherit|currentcolor|transparent|none|color-mix\(in|srgb|\d+%|\))$/iu
const size = /^[\d.]+rem$/u
const variable = /var\(--([\w-]+)/gu
const webappVariable = /^(?:portal|ui)-/u

/** One declaration of a style sheet. */
export interface Declaration {
  readonly property: string
  readonly value: string
}

function declarations(css: string): Declaration[] {
  return [...css.matchAll(/\{([^{}]*)\}/gu)].flatMap((rule) =>
    (rule[1] ?? '').split(';').map((declaration) => {
      const [property = '', ...value] = declaration.split(':')
      return { property: property.trim(), value: value.join(':').trim() }
    }),
  )
}

function withoutVariables(value: string): string {
  let rest = value
  for (let previous = ''; previous !== rest;) {
    previous = rest
    rest = rest.replaceAll(/var\([^()]*\)/gu, '')
  }
  return rest
}

/**
 * The variables a style sheet reads that are not the Webapp's `--portal-*` or `--ui-*` ones.
 * @param css - The style sheet's text.
 * @returns The names of the foreign variables.
 */
export function foreignVariables(css: string): string[] {
  return declarations(css)
    .flatMap(({ value }) => [...value.matchAll(variable)].map((match) => match[1] ?? ''))
    .filter((name) => !webappVariable.test(name))
}

/**
 * The colour and font declarations of a style sheet that set a value of their own rather than read
 * one from a variable, so would not follow the Webapp's theme. A font size in rem is allowed.
 * @param css - The style sheet's text.
 * @returns The offending declarations.
 */
export function literalThemeValues(css: string): Declaration[] {
  return declarations(css).filter(
    ({ property, value }) =>
      themed.test(property) &&
      !(property === 'font-size' && size.test(value)) &&
      withoutVariables(value)
        .split(/[\s,]+/u)
        .some((word) => word !== '' && !keyword.test(word)),
  )
}
