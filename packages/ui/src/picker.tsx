import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

/** One choice in a picker: the value it stands for and the text it shows. */
export interface Choice {
  readonly value: string
  readonly label: string
}

/** A labelled picker: its label, the picked value, the choices and what picking one does. */
export interface PickerProps {
  readonly label: string
  readonly value: string | undefined
  readonly choices: readonly Choice[]
  readonly pick: (value: string) => void
}

/**
 * A labelled picker in the Webapp's own select, disabled while it has no choices.
 * @param props - The label, the picked value, the choices and what picking one does.
 * @returns The picker.
 */
export function Picker({ label, value, choices, pick }: PickerProps): ReactNode {
  return (
    <div role="group" aria-label={label} className="ui-picker">
      <span aria-hidden="true" className="ui-picker-label">
        {label}
      </span>
      <Select value={value ?? ''} onValueChange={pick} disabled={choices.length === 0}>
        <SelectTrigger aria-label={label} className="ui-picker-trigger">
          <SelectValue placeholder="…" />
        </SelectTrigger>
        <SelectContent>
          {choices.map((choice) => (
            <SelectItem key={choice.value} value={choice.value}>
              {choice.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** A filter's picker: the picked value, or undefined for all; its choices; and what picking does. */
export interface FilterPickerProps {
  readonly label: string
  readonly value: string | undefined
  /** The label of the choice that sets no filter, as "All sessions". */
  readonly allLabel: string
  readonly choices: readonly Choice[]
  readonly pick: (value: string | undefined) => void
}

// The select needs a string for every choice, so each value is tagged, and no value can pass for
// the "all" choice
const ALL_CHOICE = 'all'
const tagged = (value: string): string => `=${value}`

/**
 * A picker for one filter, whose first choice sets none.
 * @param props - The label, the picked value, the choices, and what picking one does.
 * @returns The picker.
 */
export function FilterPicker({
  label,
  value,
  allLabel,
  choices,
  pick,
}: FilterPickerProps): ReactNode {
  return (
    <Picker
      label={label}
      value={value === undefined ? ALL_CHOICE : tagged(value)}
      choices={[
        { value: ALL_CHOICE, label: allLabel },
        ...choices.map((choice) => ({ value: tagged(choice.value), label: choice.label })),
      ]}
      pick={(picked) => {
        pick(picked === ALL_CHOICE ? undefined : picked.slice(1))
      }}
    />
  )
}
