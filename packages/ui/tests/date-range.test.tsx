// @vitest-environment happy-dom
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { expect, it } from 'vitest'

import { DateRange } from '@hermes-plugins/ui'

interface Range {
  readonly from?: string
  readonly to?: string
}

function Dates({ start }: { readonly start?: Range }): ReactNode {
  const [range, setRange] = useState<Range>(start ?? {})
  return (
    <DateRange
      from={range.from}
      to={range.to}
      onChange={(end, day) => {
        setRange({ ...range, [end]: day })
      }}
    />
  )
}

const day = (name: string): HTMLInputElement => screen.getByLabelText<HTMLInputElement>(name)

it('is a From and a To date field, in that order for Tab', async () => {
  const user = userEvent.setup()
  render(<Dates />)
  expect(day('From').type).toBe('date')
  expect(day('To').type).toBe('date')
  await user.tab()
  expect(document.activeElement).toBe(day('From'))
  await user.tab()
  expect(document.activeElement).toBe(day('To'))
})

it('reports a day set on either end', () => {
  render(<Dates />)
  fireEvent.change(day('From'), { target: { value: '2026-01-02' } })
  fireEvent.change(day('To'), { target: { value: '2026-03-04' } })
  expect(day('From').value).toBe('2026-01-02')
  expect(day('To').value).toBe('2026-03-04')
})

it('bounds each end by the other', () => {
  render(<Dates start={{ from: '2026-01-02', to: '2026-03-04' }} />)
  expect(day('From').max).toBe('2026-03-04')
  expect(day('To').min).toBe('2026-01-02')
})

it('labels each end with visible text, as a filter panel row', () => {
  render(<Dates />)
  expect([...(day('From').labels ?? [])].map((label) => label.textContent)).toEqual(['From'])
  expect([...(day('To').labels ?? [])].map((label) => label.textContent)).toEqual(['To'])
})
