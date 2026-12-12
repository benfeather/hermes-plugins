// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { DetailPlaceholder, ErrorMessage, SidebarLayout, TopBar } from '@hermes-plugins/ui'

describe('TopBar', () => {
  it('shows its start and its controls in one banner', () => {
    render(
      <TopBar start={<h1>Wiki</h1>}>
        <button type="button">Refresh</button>
      </TopBar>,
    )
    const bar = screen.getByRole('banner')
    expect(bar.querySelector('h1')?.textContent).toBe('Wiki')
    expect(bar.querySelector('button')?.textContent).toBe('Refresh')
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
