// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { Markdown } from '@hermes-plugins/ui'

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

  it('opens a relative link, and only that, through its resolver', async () => {
    const user = userEvent.setup()
    const opened: string[] = []
    const resolveLink = (href: string) => () => {
      opened.push(href)
    }
    render(
      <Markdown resolveLink={resolveLink}>
        {'see [there](#wiki:note) and [js](javascript:x)'}
      </Markdown>,
    )
    await user.click(screen.getByRole('button', { name: 'there' }))
    expect(opened).toEqual(['#wiki:note'])
    expect(screen.queryByRole('button', { name: 'js' })).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('keeps the text alone of a relative link its resolver cannot open', () => {
    render(<Markdown resolveLink={() => undefined}>{'see [there](missing.md)'}</Markdown>)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('there')).toBeDefined()
  })
})

it('shows an image as its alt text, fetching nothing', () => {
  render(<Markdown>{'![a cat](https://example.com/cat.png)'}</Markdown>)
  expect(document.querySelector('img')).toBeNull()
  expect(screen.getByText('a cat')).toBeDefined()
})
