// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'

import { PageTabs } from '@hermes-plugins/ui'
import type { PageTab } from '@hermes-plugins/ui'

type Fruit = 'apple' | 'pear' | 'plum'

const tabs: readonly PageTab<Fruit>[] = [
  { id: 'apple', label: 'Apple' },
  { id: 'pear', label: 'Pear' },
  { id: 'plum', label: 'Plum' },
]

function Tabs({ initial = 'apple' }: { readonly initial?: Fruit }): ReactNode {
  const [value, setValue] = useState<Fruit>(initial)
  return <PageTabs label="Fruit" tabs={tabs} value={value} onChange={setValue} />
}

const selected = (): string | null => screen.getByRole('tab', { selected: true }).textContent

describe('PageTabs', () => {
  it('names its tab list and marks only the selected tab', () => {
    render(<Tabs initial="pear" />)
    expect(screen.getByRole('tablist', { name: 'Fruit' })).toBeDefined()
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Apple',
      'Pear',
      'Plum',
    ])
    expect(selected()).toBe('Pear')
  })

  it('selects a tab on click', async () => {
    render(<Tabs />)
    await userEvent.click(screen.getByRole('tab', { name: 'Plum' }))
    expect(selected()).toBe('Plum')
  })

  it('keeps only the selected tab in the tab order', () => {
    render(<Tabs initial="pear" />)
    const focusable = screen.getAllByRole('tab').filter((tab) => tab.tabIndex === 0)
    expect(focusable.map((tab) => tab.textContent)).toEqual(['Pear'])
  })

  it('moves, selects and focuses with the arrow keys, wrapping at the ends', async () => {
    const user = userEvent.setup()
    render(<Tabs />)
    await user.click(screen.getByRole('tab', { name: 'Apple' }))
    await user.keyboard('{ArrowLeft}')
    expect(selected()).toBe('Plum')
    expect(document.activeElement?.textContent).toBe('Plum')
    await user.keyboard('{ArrowRight}')
    expect(selected()).toBe('Apple')
    await user.keyboard('{ArrowRight}')
    expect(document.activeElement?.textContent).toBe('Pear')
  })

  it('jumps to the first and last tab with Home and End', async () => {
    const user = userEvent.setup()
    render(<Tabs initial="pear" />)
    await user.click(screen.getByRole('tab', { name: 'Pear' }))
    await user.keyboard('{End}')
    expect(selected()).toBe('Plum')
    await user.keyboard('{Home}')
    expect(selected()).toBe('Apple')
  })
})
