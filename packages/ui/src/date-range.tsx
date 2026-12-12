import { Input } from '@hermes/plugin-sdk'
import { useId } from 'react'
import type { ReactNode } from 'react'

/** A range of days, as `YYYY-MM-DD`, and what changing either end does. */
export interface DateRangeProps {
  readonly from: string | undefined
  readonly to: string | undefined
  /** Called with the end changed and its day, or the empty string when it is cleared. */
  readonly onChange: (end: 'from' | 'to', day: string) => void
}

/**
 * The From and To day pickers of a filter panel, each a labelled row bounded by the other.
 * @param props - The range, and what changing either end does.
 * @returns The pickers.
 */
export function DateRange({ from, to, onChange }: DateRangeProps): ReactNode {
  const id = useId()
  return (
    <div className="ui-date-range">
      <label htmlFor={`${id}from`} className="ui-field-label">
        From
      </label>
      <Input
        id={`${id}from`}
        type="date"
        value={from ?? ''}
        max={to}
        onChange={(event) => {
          onChange('from', event.currentTarget.value)
        }}
      />
      <label htmlFor={`${id}to`} className="ui-field-label">
        To
      </label>
      <Input
        id={`${id}to`}
        type="date"
        value={to ?? ''}
        min={from}
        onChange={(event) => {
          onChange('to', event.currentTarget.value)
        }}
      />
    </div>
  )
}
