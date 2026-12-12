// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { ReactNode } from 'react'

import {
  ContentColumn,
  DetailPlaceholder,
  ErrorMessage,
  PageTabs,
  SidebarLayout,
  TopBar,
  uiStyles,
} from '@hermes-plugins/ui'

describe('TopBar', () => {
  it('shows its title and its controls in one banner', () => {
    render(
      <TopBar title="Wiki">
        <button type="button">Refresh</button>
      </TopBar>,
    )
    const bar = screen.getByRole('banner')
    expect(bar.querySelector('h1')?.textContent).toBe('Wiki')
    expect(bar.querySelector('button')?.textContent).toBe('Refresh')
  })

  it('heads its tabs with a title that is not a tab', () => {
    const tabs = [{ id: 'one', label: 'One' }] as const
    render(
      <TopBar
        title="Memory"
        tabs={<PageTabs label="Pages" tabs={tabs} value="one" onChange={() => {}} />}
      />,
    )
    const title = screen.getByRole('heading', { name: 'Memory' })
    const tabList = screen.getByRole('tablist')
    expect(tabList.contains(title)).toBe(false)
    expect(title.compareDocumentPosition(tabList) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0)
  })

  it('keeps one height whatever its controls are', () => {
    expect(uiStyles('.root')).toMatch(/\.ui-top-bar\{[^}]*min-height:/u)
  })

  it('types its title at the tabs’ size, not as the Webapp’s display h1', () => {
    document.documentElement.dataset['shell'] = 'portal'
    const onSurface = titleLook(`${bodyFont}\n${pageTitle}\n${uiStyles('.a')}`)
    delete document.documentElement.dataset['shell']
    expect(onSurface).toEqual({
      fontFamily: 'sans-serif',
      fontSize: '14px',
      fontWeight: '600',
      letterSpacing: '0px',
    })
  })

  it('divides its title from its tabs, and draws no divider without tabs', () => {
    const tabs = [{ id: 'one', label: 'One' }] as const
    const { container, rerender } = render(
      <TopBar
        title="Memory"
        tabs={<PageTabs label="Pages" tabs={tabs} value="one" onChange={() => {}} />}
      />,
    )
    const divider = container.querySelector('.ui-top-bar-divider')
    expect(divider?.previousElementSibling?.textContent).toBe('Memory')
    expect(divider?.nextElementSibling?.querySelector('[role=tablist]')).not.toBeNull()
    expect(divider?.getAttribute('aria-hidden')).toBe('true')
    rerender(<TopBar title="Wiki" />)
    expect(container.querySelector('.ui-top-bar-divider')).toBeNull()
  })
})

// The Webapp's portal shell types every h1 on a page surface as the page's display title
const pageTitle =
  ":root[data-shell='portal'] [data-page-surface] h1{font-family:serif;font-size:40px;font-weight:400;letter-spacing:2px}"
const bodyFont = ':root{--portal-font-body:sans-serif;--portal-type-body-size:.875rem}'

function titleLook(css: string): Partial<CSSStyleDeclaration> {
  const style = document.createElement('style')
  style.textContent = css
  document.head.append(style)
  const { unmount } = render(
    <div className="a" data-page-surface="">
      <TopBar title="Wiki" />
    </div>,
  )
  const { fontFamily, fontSize, fontWeight, letterSpacing } = getComputedStyle(
    screen.getByRole('heading', { name: 'Wiki' }),
  )
  unmount()
  style.remove()
  return { fontFamily, fontSize, fontWeight, letterSpacing }
}

describe('SidebarLayout', () => {
  // The Webapp zeroes the side borders of every aside in its layout, which would hide the divider
  it('puts the sidebar in a named nav beside a named detail', () => {
    render(
      <SidebarLayout sidebar="Files" detail="Note">
        <p>list</p>
        <p>note</p>
      </SidebarLayout>,
    )
    expect(screen.getByRole('navigation', { name: 'Files' }).textContent).toBe('list')
    expect(screen.getByRole('region', { name: 'Note' }).textContent).toBe('note')
    expect(document.querySelector('aside')).toBeNull()
  })

  it('heads the sidebar with a header that stays put while the list under it scrolls', () => {
    render(
      <SidebarLayout sidebar="Files" detail="Note" header={<input aria-label="Find" />}>
        <p>list</p>
        <p>note</p>
      </SidebarLayout>,
    )
    const sidebar = screen.getByRole('navigation', { name: 'Files' })
    const find = screen.getByRole('textbox', { name: 'Find' })
    const list = screen.getByText('list')
    expect(sidebar.contains(find)).toBe(true)
    expect(find.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0)
    const scroller = list.closest('.ui-sidebar-list')
    expect(scroller?.contains(find)).toBe(false)
    expect(uiStyles('.root')).toMatch(/\.ui-sidebar-list\{[^}]*overflow:auto/u)
    expect(uiStyles('.root')).not.toMatch(/\.ui-sidebar\{[^}]*overflow:auto/u)
  })
})

function readingColumn(content: ReactNode): HTMLElement | undefined {
  const style = document.createElement('style')
  style.textContent = uiStyles('.root')
  document.head.append(style)
  render(<div className="root">{content}</div>)
  let element = screen.getByText('note').parentElement
  while (element !== null && !element.classList.contains('root')) {
    const { maxWidth, marginLeft, marginRight } = getComputedStyle(element)
    if (maxWidth !== 'none' && maxWidth !== '' && marginLeft === 'auto' && marginRight === 'auto') {
      break
    }
    element = element.parentElement
  }
  style.remove()
  return element === null || element.classList.contains('root') ? undefined : element
}

describe('ContentColumn', () => {
  it("caps a sidebar layout's detail at reading width and centres it", () => {
    const column = readingColumn(
      <SidebarLayout sidebar="Files" detail="Note">
        <p>list</p>
        <p>note</p>
      </SidebarLayout>,
    )
    expect(column?.closest('section')).toBe(screen.getByRole('region', { name: 'Note' }))
  })

  it('caps a page without a sidebar the same way', () => {
    expect(
      readingColumn(
        <ContentColumn>
          <p>note</p>
        </ContentColumn>,
      ),
    ).toBeInstanceOf(HTMLElement)
  })
})

describe('DetailPlaceholder', () => {
  it('is busy and silent while the detail loads', () => {
    const { container } = render(<DetailPlaceholder error={undefined} />)
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('reports a failed request instead', () => {
    render(<DetailPlaceholder error="It broke" />)
    expect(screen.getByRole('alert').textContent).toBe('It broke')
  })
})

describe('ErrorMessage', () => {
  it('announces its message', () => {
    render(<ErrorMessage>It broke</ErrorMessage>)
    expect(screen.getByRole('alert').textContent).toBe('It broke')
  })
})
