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
})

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
