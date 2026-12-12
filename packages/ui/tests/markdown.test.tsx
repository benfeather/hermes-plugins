// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'

import { Markdown } from '@hermes-plugins/ui'
import type { MarkdownLinkProps } from '@hermes-plugins/ui'

function Local({ href, children }: MarkdownLinkProps): ReactNode {
  return (
    <button type="button" title={href}>
      {children}
    </button>
  )
}

it('renders no raw HTML', () => {
  render(<Markdown>{'<img src="x" onerror="alert(1)">\nafter'}</Markdown>)
  expect(document.querySelector('img')).toBeNull()
  expect(screen.getByText('after')).toBeDefined()
})

describe('links', () => {
  it.each(['https://example.com/a', 'http://example.com/a', 'mailto:someone@example.com'])(
    'keeps %s, opening it apart from the page',
    (href) => {
      render(<Markdown>{`see [there](${href})`}</Markdown>)
      const link = screen.getByRole('link', { name: 'there' })
      expect(link.getAttribute('href')).toBe(href)
      expect(link.getAttribute('rel')).toContain('noopener')
    },
  )

  it.each([
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    'data:text/html,hi',
    'vbscript:x',
    ' java\tscript:x',
    'note.md',
  ])('drops %s, keeping its text', (href) => {
    render(<Markdown>{`see [there](${href})`}</Markdown>)
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('there')).toBeDefined()
  })

  it('hands a relative link, and only that, to the local link renderer', () => {
    render(
      <Markdown localLink={Local}>{'see [there](#wiki:note) and [js](javascript:x)'}</Markdown>,
    )
    expect(screen.getByRole('button', { name: 'there' }).title).toBe('#wiki:note')
    expect(screen.queryByRole('button', { name: 'js' })).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
  })
})

it('shows an image as its alt text, fetching nothing', () => {
  render(<Markdown>{'![a cat](https://example.com/cat.png)'}</Markdown>)
  expect(document.querySelector('img')).toBeNull()
  expect(screen.getByText('a cat')).toBeDefined()
})
