// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  COARSE_POINTER,
  FilterToggle,
  NARROW_PAGE,
  PageTabs,
  SidebarLayout,
  TopBar,
  uiStyles,
} from '@hermes-plugins/ui'

// happy-dom applies no container query or pointer media query, so each test that needs one
// swaps its condition for one that always holds
function applyStyles(css: string): void {
  const style = document.createElement('style')
  style.textContent = css
  style.dataset['test'] = ''
  document.head.append(style)
}

function page(content: ReactNode, conditions: readonly string[]): HTMLElement {
  let css = uiStyles('.a')
  for (const condition of conditions) css = css.replaceAll(condition, '@media all')
  applyStyles(css)
  return render(<div className="a">{content}</div>).container
}

afterEach(() => {
  for (const style of document.querySelectorAll('style[data-test]')) style.remove()
})

function layout(closeDetail?: () => void): ReactNode {
  return (
    <SidebarLayout sidebar="Files" detail="Note" closeDetail={closeDetail}>
      <p>list</p>
      <p>note</p>
    </SidebarLayout>
  )
}

const shown = (element: Element): boolean =>
  getComputedStyle(element).display !== 'none' && getComputedStyle(element).visibility !== 'hidden'
const part = (root: HTMLElement, tag: 'nav' | 'section'): Element =>
  root.querySelector(`.ui-sidebar-layout>${tag}`) ?? root
const tracks = (element: Element): number =>
  getComputedStyle(element).gridTemplateColumns.split(/\s+(?![^(]*\))/u).length

describe('a narrow page', () => {
  it('is measured on the plugin root, not the viewport', () => {
    expect(NARROW_PAGE).toMatch(/^@container ui-page /u)
    expect(uiStyles('.a')).toMatch(/(?:^|\n)\.a\{[^}]*container:ui-page\/inline-size/u)
  })

  it('shows the sidebar beside the detail when wide', () => {
    const root = page(layout(), [])
    expect(tracks(root.querySelector('.ui-sidebar-layout') ?? root)).toBe(2)
    expect(shown(part(root, 'nav'))).toBe(true)
    expect(shown(part(root, 'section'))).toBe(true)
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
  })

  it('keeps the back bar off a wide page while a detail is open', () => {
    const root = page(
      layout(() => {}),
      [],
    )
    expect(shown(root.querySelector('.ui-detail-back') ?? root)).toBe(false)
  })

  it('stacks to one column, showing the list alone until something is open', () => {
    const root = page(layout(), [NARROW_PAGE])
    expect(tracks(root.querySelector('.ui-sidebar-layout') ?? root)).toBe(1)
    expect(shown(part(root, 'nav'))).toBe(true)
    expect(shown(part(root, 'section'))).toBe(false)
  })

  it('shows an open detail alone, under a back button that closes it', async () => {
    const closeDetail = vi.fn<() => void>()
    const root = page(layout(closeDetail), [NARROW_PAGE])
    expect(shown(part(root, 'nav'))).toBe(false)
    expect(shown(part(root, 'section'))).toBe(true)
    expect(shown(root.querySelector('.ui-detail-back') ?? root)).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(closeDetail).toHaveBeenCalledOnce()
  })

  it('lets the top bar’s tabs scroll rather than widen the page', () => {
    const tabs = [{ id: 'one', label: 'One' }] as const
    const root = page(
      <TopBar
        title="Memory"
        tabs={<PageTabs label="Pages" tabs={tabs} value="one" onChange={() => {}} />}
      />,
      [NARROW_PAGE],
    )
    const bar = root.querySelector('.portal-page-tabs') ?? root
    expect(getComputedStyle(bar).overflowX).toBe('auto')
    expect(getComputedStyle(root.querySelector('.ui-top-bar-start') ?? root).minWidth).toBe('0')
  })
})

const tabs = ['one', 'two', 'three'].map((id) => ({ id, label: id }))

function stubRect(element: Element, left: number, right: number): void {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(
    DOMRect.fromRect({ x: left, width: right - left, y: 0, height: 10 }),
  )
}

it('scrolls the selected tab into view when the tabs overflow', () => {
  const { container, rerender } = render(
    <PageTabs label="Pages" tabs={tabs} value="one" onChange={() => {}} />,
  )
  const bar = container.querySelector('.portal-page-tabs') ?? container
  const last = container.querySelector('[data-tab-id=three]') ?? container
  stubRect(bar, 0, 100)
  stubRect(last, 150, 200)
  rerender(<PageTabs label="Pages" tabs={tabs} value="three" onChange={() => {}} />)
  expect(bar.scrollLeft).toBe(100)
})

describe('under a finger', () => {
  const pixels = (size: string): number =>
    Number(size.replace(/(?:rem|px)$/u, '')) * (size.endsWith('rem') ? 16 : 1)

  const toggle = <FilterToggle open={false} onToggle={() => {}} active={false} controls="p" />

  it('gives icon buttons a 44px square target', () => {
    const touch = page(toggle, [COARSE_POINTER]).querySelector('.ui-icon-button')
    const { minWidth, minHeight } = getComputedStyle(touch ?? document.body)
    expect([pixels(minWidth), pixels(minHeight)]).toEqual([44, 44])
  })

  it('leaves icon buttons compact for a mouse', () => {
    const mouse = page(toggle, []).querySelector('.ui-icon-button')
    expect(pixels(getComputedStyle(mouse ?? document.body).minHeight) || 0).toBeLessThan(44)
  })
})
