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

function renderUnder(rootClass: string, markdown = note): HTMLElement {
  const { container } = render(
    <div className={rootClass}>
      <Markdown>{markdown}</Markdown>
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

// happy-dom leaves a size read through a variable's fallback in rem
function pixels(size: string): number {
  const [, value = '0', unit] = /^([\d.]+)(px|rem)$/u.exec(size) ?? []
  return Number(value) * (unit === 'rem' ? 16 : 1)
}

it('sizes headings down from h1 to the body text', () => {
  const style = document.createElement('style')
  style.textContent = uiStyles('.a')
  document.head.append(style)
  const levels = ['#', '##', '###', '####', '#####', '######'].map((marks) => `${marks} Level`)
  const inside = renderUnder('a', [...levels, 'Body text.'].join('\n'))
  const sizes = [...inside.querySelectorAll('h1,h2,h3,h4,h5,h6,p')].map((element) =>
    pixels(getComputedStyle(element).fontSize),
  )
  style.remove()
  expect(sizes).toHaveLength(7)
  expect(sizes.toSorted((a, b) => b - a)).toEqual(sizes)
  expect(sizes[0]).toBeGreaterThan(sizes.at(-1) ?? 0)
})
