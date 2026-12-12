// @vitest-environment happy-dom
import { render } from '@testing-library/react'
import { expect, it } from 'vitest'

import { Markdown, uiStyles } from '@hermes-plugins/ui'

const note = [
  '# Title',
  '- an item',
  'Some [link](https://example.com) and ![a picture](https://example.com/a.png).',
].join('\n')

function selectors(css: string): string[] {
  const style = document.createElement('style')
  style.textContent = css
  document.head.append(style)
  const rules = [...(style.sheet?.cssRules ?? [])]
  style.remove()
  return rules.flatMap((rule) => (rule instanceof CSSStyleRule ? [rule.selectorText] : []))
}

function renderUnder(rootClass: string): HTMLElement {
  const { container } = render(
    <div className={rootClass}>
      <Markdown>{note}</Markdown>
    </div>,
  )
  return container
}

it('styles the library components under the root it is given', () => {
  const inside = renderUnder('a')
  const styled = selectors(uiStyles('.a')).filter(
    (selector) => inside.querySelector(selector) !== null,
  )
  expect(styled).not.toHaveLength(0)
})

it("leaves elements outside that root alone, another root's copy among them", () => {
  renderUnder('a')
  renderUnder('b')
  render(<Markdown>{note}</Markdown>)
  const leaks = selectors(uiStyles('.a')).filter((selector) =>
    [...document.querySelectorAll(selector)].some((element) => element.closest('.a') === null),
  )
  expect(leaks).toEqual([])
})
