import { fireEvent, screen } from '@testing-library/react'

/**
 * Sets the labelled field to a value in one change. Typing it instead renders the page once per
 * character, which a test that only cares about the value need not pay for.
 * @param label - The field's accessible name.
 * @param value - The text the field is left holding.
 */
export function fill(label: string, value: string): void {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}
