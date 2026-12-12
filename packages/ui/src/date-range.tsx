import { Input } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

/** A range of days, as `YYYY-MM-DD`, and what changing either end does. */
export interface DateRangeProps {
  readonly from: string | undefined
  readonly to: string | undefined
  /** Called with the end changed and its day, or the empty string when it is cleared. */
  readonly onChange: (end: 'from' | 'to', day: string) => void
}

/**
 * The From and To day pickers of a filter panel, each bounded by the other.
 * @param props - The range, and what changing either end does.
 * @returns The pickers.
 */
export function DateRange({ from, to, onChange }: DateRangeProps): ReactNode {
  return (
    <div className="ui-date-range">
      <Input
        type="date"
        aria-label="From"
        value={from ?? ''}
        max={to}
        onChange={(event) => {
          onChange('from', event.currentTarget.value)
        }}
      />
      <Input
        type="date"
        aria-label="To"
        value={to ?? ''}
        min={from}
        onChange={(event) => {
          onChange('to', event.currentTarget.value)
        }}
      />
    </div>
  )
}
