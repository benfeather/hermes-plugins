// @vitest-environment happy-dom
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { expect, it } from 'vitest'

import {
  DetailPlaceholder,
  Markdown,
  PageTabs,
  RowList,
  SidebarLayout,
  TopBar,
  scopeRules,
  uiStyles,
} from '@hermes-plugins/ui'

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

const tabs = [{ id: 'one', label: 'One' }] as const

function Everything(): ReactNode {
  return (
    <>
      <TopBar
        title="Title"
        tabs={<PageTabs label="Pages" tabs={tabs} value="one" onChange={() => {}} />}
      />
      <SidebarLayout sidebar="Rows" detail="Detail">
        <RowList
          label="Rows"
          list={{ items: undefined, loading: true, error: 'failed', loadMore: () => {} }}
          emptyTitle="None"
        >
          {undefined}
        </RowList>
        <DetailPlaceholder error={undefined} />
      </SidebarLayout>
      <Markdown>{note}</Markdown>
    </>
  )
}

function renderUnder(rootClass: string): HTMLElement {
  const { container } = render(
    <div className={rootClass}>
      <Everything />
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
  render(<Everything />)
  const leaks = selectors(uiStyles('.a')).filter((selector) =>
    [...document.querySelectorAll(selector)].some((element) => element.closest('.a') === null),
  )
  expect(leaks).toEqual([])
})

it("scopes a plugin's own rules under its root, & naming the root itself", () => {
  const css = scopeRules('.a', [
    ['&', 'gap:3px'],
    ['.page-note', 'gap:5px'],
  ])
  const style = document.createElement('style')
  style.textContent = css
  document.head.append(style)
  const { container } = render(
    <>
      <div className="a">
        <p className="page-note">inside</p>
      </div>
      <p className="page-note">outside</p>
    </>,
  )
  const [root, inside, outside] = ['.a', '.a .page-note', ':scope>.page-note'].map(
    (selector) => getComputedStyle(container.querySelector(selector) ?? container).gap,
  )
  style.remove()
  expect([root, inside]).toEqual(['3px', '5px'])
  expect(outside).not.toBe('5px')
})

// The Webapp styles its own page tabs, so the library's tab rules only fill in where its are missing
it("yields to the Webapp's own page tab rules", () => {
  const style = document.createElement('style')
  style.textContent = `.portal-page-tabs-list{gap:7px}\n${uiStyles('.a')}`
  document.head.append(style)
  renderUnder('a')
  const list = document.querySelector('.portal-page-tabs-list')
  expect(list && getComputedStyle(list).gap).toBe('7px')
  style.remove()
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
  const { container } = render(
    <div className="a">
      <Markdown>{[...levels, 'Body text.'].join('\n')}</Markdown>
    </div>,
  )
  const sizes = [...container.querySelectorAll('h1,h2,h3,h4,h5,h6,p')].map((element) =>
    pixels(getComputedStyle(element).fontSize),
  )
  style.remove()
  expect(sizes).toHaveLength(7)
  expect(sizes.toSorted((a, b) => b - a)).toEqual(sizes)
  expect(sizes[0]).toBeGreaterThan(sizes.at(-1) ?? 0)
})

// The test double renders no lists, so this markup stands in for Streamdown's
const lists = `<div class="ui-markdown"><div>
<ul><li>an item<ul><li>a nested item</li></ul></li></ul>
<ol><li><p>a loose step</p></li></ol>
</div></div>`

it('keeps list markers inside the text column, indenting a nested list under its item', () => {
  const style = document.createElement('style')
  style.textContent = uiStyles('.a')
  document.head.append(style)
  const { container } = render(<div className="a" dangerouslySetInnerHTML={{ __html: lists }} />)
  const computed = (selector: string): CSSStyleDeclaration =>
    getComputedStyle(container.querySelector(selector) ?? container)
  const markers = [...container.querySelectorAll('ul,ol')].map(
    (list) => getComputedStyle(list).listStylePosition,
  )
  const [outer, nested] = ['ul', 'ul ul'].map((selector) => pixels(computed(selector).paddingLeft))
  const loose = computed('ol p').display
  style.remove()
  expect(new Set(markers)).toEqual(new Set(['inside']))
  expect(outer).toBe(0)
  expect(nested).toBeGreaterThan(0)
  expect(loose).toBe('inline')
})

// The Webapp's portal shell types every h1 on a page surface as the page's display title
const pageTitle =
  ":root[data-shell='portal'] [data-page-surface] h1{font-family:serif;font-size:40px;letter-spacing:2px}"
const bodyFont = ':root{--portal-font-body:sans-serif}'

function noteHeading(css: string): string {
  const style = document.createElement('style')
  style.textContent = css
  document.head.append(style)
  const { container, unmount } = render(
    <div className="a" data-page-surface="">
      <div
        className="ui-markdown"
        dangerouslySetInnerHTML={{ __html: '<div><h1 data-streamdown="heading-1">Note</h1></div>' }}
      />
    </div>,
  )
  const heading = getComputedStyle(container.querySelector('h1') ?? container)
  const look = `${heading.fontFamily};${heading.fontSize};${heading.letterSpacing}`
  unmount()
  style.remove()
  return look
}

it("keeps a note's h1 in the Markdown look on a page surface, not the page title's", () => {
  document.documentElement.dataset['shell'] = 'portal'
  const onSurface = noteHeading(`${bodyFont}\n${pageTitle}\n${uiStyles('.a')}`)
  const alone = noteHeading(`${bodyFont}\n${uiStyles('.a')}`)
  delete document.documentElement.dataset['shell']
  expect(onSurface).toBe(alone)
})
