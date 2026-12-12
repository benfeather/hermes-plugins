// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { FilterPicker, Picker } from '@hermes-plugins/ui'

const colours = [
  { value: 'red', label: 'Red' },
  { value: 'blue', label: 'Blue' },
]

describe('the picker', () => {
  it('is a combobox in a group, both named by its label, that Tab reaches', async () => {
    const user = userEvent.setup()
    render(<Picker label="Colour" value="red" choices={colours} pick={() => {}} />)
    expect(screen.getByRole('group', { name: 'Colour' })).toBeDefined()
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Colour' }))
  })

  it('reports the value of the choice picked', async () => {
    const user = userEvent.setup()
    const picked: string[] = []
    render(
      <Picker
        label="Colour"
        value="red"
        choices={colours}
        pick={(v) => {
          picked.push(v)
        }}
      />,
    )
    await user.click(screen.getByRole('option', { name: 'Blue' }))
    expect(picked).toEqual(['blue'])
  })

  it('is disabled, and skipped by Tab, with nothing to pick', async () => {
    const user = userEvent.setup()
    render(<Picker label="Colour" value={undefined} choices={[]} pick={() => {}} />)
    expect(screen.getByRole<HTMLButtonElement>('combobox').disabled).toBe(true)
    await user.tab()
    expect(document.activeElement).toBe(document.body)
  })
})

describe('the filter picker', () => {
  const picks = (): (string | undefined)[] => []

  it('leads with a choice that sets no filter', async () => {
    const user = userEvent.setup()
    const picked = picks()
    render(
      <FilterPicker
        label="Colour"
        value="red"
        allLabel="All colours"
        choices={colours}
        pick={(v) => {
          picked.push(v)
        }}
      />,
    )
    const options = screen.getAllByRole('option')
    expect(options[0]?.textContent).toBe('All colours')
    await user.click(options[0] ?? document.body)
    await user.click(screen.getByRole('option', { name: 'Blue' }))
    expect(picked).toEqual([undefined, 'blue'])
  })

  it('tells a choice whose value looks like the no-filter choice from it', async () => {
    const user = userEvent.setup()
    const picked = picks()
    render(
      <FilterPicker
        label="Colour"
        value={undefined}
        allLabel="All"
        choices={[{ value: 'all', label: 'Literally all' }]}
        pick={(v) => {
          picked.push(v)
        }}
      />,
    )
    expect(screen.getByRole('option', { name: 'All' }).getAttribute('aria-selected')).toBe('true')
    await user.click(screen.getByRole('option', { name: 'Literally all' }))
    expect(picked).toEqual(['all'])
  })
})
