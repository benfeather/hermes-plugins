// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, expect, it } from 'vitest'

import { FilterBar, uiStyles } from '@hermes-plugins/ui'

beforeEach(() => {
  window.localStorage.clear()
})

interface BarProps {
  readonly panelKey?: string
  readonly active?: boolean
  readonly submit?: () => void
}

function bar({ panelKey = 'test:filters', active = false, submit }: BarProps = {}): ReactNode {
  return (
    <FilterBar
      label="Note filters"
      search={{
        label: 'Search notes',
        value: 'cats',
        onChange: () => {},
        onSubmit: submit,
      }}
      active={active}
      panelKey={panelKey}
    >
      <button type="button">Tagged</button>
    </FilterBar>
  )
}

const toggle = (): HTMLElement => screen.getByRole('button', { name: /^Filters/u })
const panelFilter = (): HTMLElement | null => screen.queryByRole('button', { name: 'Tagged' })

it('is a search region named by its label, holding the search box', () => {
  render(bar())
  const region = screen.getByRole('search', { name: 'Note filters' })
  expect(region.contains(screen.getByRole('searchbox', { name: 'Search notes' }))).toBe(true)
})

it('shows its panel only while the toggle is expanded', async () => {
  const user = userEvent.setup()
  render(bar())
  expect(panelFilter()).toBeNull()
  await user.click(toggle())
  expect(toggle().getAttribute('aria-expanded')).toBe('true')
  expect(
    document.querySelector(`[id="${toggle().getAttribute('aria-controls') ?? ''}"]`),
  ).not.toBeNull()
  expect(panelFilter()).not.toBeNull()
})

it('keeps the panel open or closed across mounts sharing its key', async () => {
  const user = userEvent.setup()
  const first = render(bar())
  await user.click(toggle())
  first.unmount()
  render(bar())
  expect(toggle().getAttribute('aria-expanded')).toBe('true')
})

it('starts closed under another key', async () => {
  const user = userEvent.setup()
  const first = render(bar())
  await user.click(toggle())
  first.unmount()
  render(bar({ panelKey: 'test:other' }))
  expect(toggle().getAttribute('aria-expanded')).toBe('false')
})

it('marks the closed toggle while a panel filter is set', () => {
  render(bar({ active: true }))
  expect(toggle().getAttribute('aria-label')).toBe('Filters (some set)')
})

it('submits the search on Enter', async () => {
  const user = userEvent.setup()
  let submits = 0
  render(
    bar({
      submit: () => {
        submits += 1
      },
    }),
  )
  await user.type(screen.getByRole('searchbox'), '{Enter}')
  expect(submits).toBe(1)
})

it("lines its panel's rows up on one grid, labels in one column and controls in the other", () => {
  const styles = uiStyles('.root')
  expect(styles).toMatch(/\.ui-filter-panel\{[^}]*display:grid;[^}]*grid-template-columns:/u)
  expect(styles).toMatch(/\.ui-filter-panel>\*\{[^}]*grid-template-columns:subgrid/u)
})
