// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { RowList } from '@hermes-plugins/ui'
import type { RowListState } from '@hermes-plugins/ui'

const loaded: RowListState = {
  items: ['one'],
  loading: false,
  error: undefined,
  loadMore: undefined,
}

function renderList(list: Partial<RowListState>): void {
  render(
    <RowList label="Notes" list={{ ...loaded, ...list }} emptyTitle="No notes yet">
      <li>one</li>
    </RowList>,
  )
}

describe('RowList', () => {
  it('shows placeholder rows, not its rows, until the first page arrives', () => {
    renderList({ items: undefined, loading: true })
    const list = screen.getByRole('list', { name: 'Notes', busy: true })
    expect(list.children.length).toBeGreaterThan(0)
    expect(screen.queryByText('one')).toBeNull()
  })

  it('shows its rows once they arrive', () => {
    renderList({})
    expect(screen.getByRole('list', { name: 'Notes', busy: false }).textContent).toBe('one')
  })

  it('stays busy while a later page loads', () => {
    renderList({ loading: true })
    expect(screen.getByRole('list', { name: 'Notes', busy: true }).textContent).toBe('one')
  })

  it('shows the empty state only when the list is empty', () => {
    renderList({})
    expect(screen.queryByText('No notes yet')).toBeNull()
    renderList({ items: [] })
    expect(screen.getByText('No notes yet')).toBeDefined()
  })

  it('reports a failed request', () => {
    renderList({ error: 'It broke' })
    expect(screen.getByRole('alert').textContent).toBe('It broke')
  })

  it('offers "Load more" only while pages remain, and calls back on click', async () => {
    renderList({})
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
    const loadMore = vi.fn<() => void>()
    renderList({ loadMore })
    await userEvent.click(screen.getByRole('button', { name: 'Load more' }))
    expect(loadMore).toHaveBeenCalledOnce()
  })

  it('disables "Load more" while a page loads', () => {
    renderList({ loading: true, loadMore: () => {} })
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Load more' }).disabled).toBe(true)
  })
})
