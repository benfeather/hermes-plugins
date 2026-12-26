import { fireEvent, screen } from '@testing-library/react'

/**
 * Sets the labelled field to a value in one change. Typing it instead renders the page once per
 * character, which a test that only cares about the value need not pay for.
 */
export function fill(label: string, value: string): void {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}
