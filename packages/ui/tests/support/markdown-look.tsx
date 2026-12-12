import { render } from '@testing-library/react'

import { Markdown } from '../../src/index.ts'

const note = [
  '# Title',
  '## Section',
  '### Part',
  '- an item',
  '- another item',
  'Body text with a [link](https://example.com).',
].join('\n')

const properties = [
  'color',
  'font-size',
  'font-style',
  'font-weight',
  'line-height',
  'list-style-type',
  'margin-bottom',
  'margin-top',
  'padding-left',
  'white-space',
]

/**
 * The text style of each element of a Markdown note rendered under a plugin's root with a style
 * sheet applied, so a test can compare one sheet's look with another's.
 * @param rootClass - The plugin's root class, as `wiki-browser`.
 * @param css - The style sheet to apply.
 * @returns Each element's tag and computed text properties.
 */
export function markdownLook(rootClass: string, css: string): string[] {
  const style = document.createElement('style')
  style.textContent = css
  document.head.append(style)
  const { container, unmount } = render(
    <div className={rootClass}>
      <Markdown>{note}</Markdown>
    </div>,
  )
  const look = [...container.querySelectorAll('.ui-markdown *')].map((element) => {
    const computed = getComputedStyle(element)
    const values = properties.map(
      (property) => `${property}:${computed.getPropertyValue(property)}`,
    )
    return `${element.tagName} ${values.join(';')}`
  })
  unmount()
  style.remove()
  return look
}
