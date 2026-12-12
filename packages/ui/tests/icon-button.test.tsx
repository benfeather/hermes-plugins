// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'

import { FilterToggle, IconButton, RefreshButton } from '@hermes-plugins/ui'

it('names an icon button by its label, and runs it from the keyboard', async () => {
  const user = userEvent.setup()
  let clicks = 0
  render(
    <IconButton
      icon="trash"
      label="Delete"
      onClick={() => {
        clicks += 1
      }}
    />,
  )
  await user.tab()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Delete' }))
  await user.keyboard('{Enter}')
  await user.keyboard(' ')
  expect(clicks).toBe(2)
})

it('refreshes when the refresh button is pressed', async () => {
  const user = userEvent.setup()
  let refreshes = 0
  render(
    <RefreshButton
      onRefresh={() => {
        refreshes += 1
      }}
    />,
  )
  await user.click(screen.getByRole('button', { name: 'Refresh' }))
  expect(refreshes).toBe(1)
})

describe('the filter toggle', () => {
  function Toggle({ active }: { readonly active: boolean }): ReactNode {
    const [open, setOpen] = useState(false)
    return (
      <>
        <FilterToggle open={open} onToggle={setOpen} active={active} controls="panel" />
        <div id="panel" hidden={!open} />
      </>
    )
  }

  const toggle = (): HTMLElement => screen.getByRole('button', { name: /^Filters/u })

  it('reports whether its panel is open, toggling from the keyboard', async () => {
    const user = userEvent.setup()
    render(<Toggle active={false} />)
    expect(toggle().getAttribute('aria-expanded')).toBe('false')
    expect(toggle().getAttribute('aria-controls')).toBe('panel')
    await user.tab()
    await user.keyboard('{Enter}')
    expect(toggle().getAttribute('aria-expanded')).toBe('true')
    await user.keyboard(' ')
    expect(toggle().getAttribute('aria-expanded')).toBe('false')
  })

  it('shows its dot while a filter is set in the closed panel', async () => {
    const user = userEvent.setup()
    render(<Toggle active />)
    expect(toggle().getAttribute('aria-label')).toBe('Filters (some set)')
    expect(toggle().querySelector('[aria-hidden="true"]:not([data-codicon])')).not.toBeNull()
    await user.click(toggle())
    expect(toggle().getAttribute('aria-label')).toBe('Filters')
    expect(toggle().querySelector('[aria-hidden="true"]:not([data-codicon])')).toBeNull()
  })

  it('shows no dot while no filter is set', () => {
    render(<Toggle active={false} />)
    expect(toggle().getAttribute('aria-label')).toBe('Filters')
    expect(toggle().querySelector('[aria-hidden="true"]:not([data-codicon])')).toBeNull()
  })
})
