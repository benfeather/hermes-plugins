// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { expect, it } from 'vitest'

import { SearchInput } from '@hermes-plugins/ui'

function Typed({ submit }: { readonly submit?: (q: string) => void }): ReactNode {
  const [q, setQ] = useState('')
  return (
    <SearchInput
      label="Search notes"
      value={q}
      onChange={setQ}
      onSubmit={
        submit &&
        (() => {
          submit(q)
        })
      }
    />
  )
}

it('is a search box named by its label, showing what is typed', async () => {
  const user = userEvent.setup()
  render(<Typed />)
  await user.type(screen.getByRole('searchbox', { name: 'Search notes' }), 'cats')
  expect(screen.getByRole<HTMLInputElement>('searchbox').value).toBe('cats')
})

it('submits the typed text on Enter, and on no other key', async () => {
  const user = userEvent.setup()
  const submitted: string[] = []
  render(
    <Typed
      submit={(q) => {
        submitted.push(q)
      }}
    />,
  )
  await user.type(screen.getByRole('searchbox'), 'cats dogs')
  expect(submitted).toEqual([])
  await user.keyboard('{Enter}')
  expect(submitted).toEqual(['cats dogs'])
})

it('takes Enter without a submit', async () => {
  const user = userEvent.setup()
  render(<Typed />)
  await user.type(screen.getByRole('searchbox'), 'cats{Enter}')
  expect(screen.getByRole<HTMLInputElement>('searchbox').value).toBe('cats')
})

it("reads Ben's placeholder, search...", () => {
  render(<Typed />)
  expect(screen.getByRole<HTMLInputElement>('searchbox').placeholder).toBe('search...')
})

it('describes Enter as what runs a search that waits for it, and only then', () => {
  const { unmount } = render(<Typed submit={() => {}} />)
  expect(screen.getByRole('searchbox', { description: /Enter/u })).toBeDefined()
  unmount()
  render(<Typed />)
  expect(screen.queryByRole('searchbox', { description: /Enter/u })).toBeNull()
})
