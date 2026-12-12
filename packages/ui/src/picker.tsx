import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

/** One choice a picker offers: the value it reports, and the label it shows. */
export interface Choice {
  readonly value: string
  readonly label: string
}

interface PickerBase {
  readonly label: string
  /** The picked choice's value, or undefined for none (the unset choice, when it has one). */
  readonly value: string | undefined
  readonly choices: readonly Choice[]
}

/** A picker of one of its choices, or, given an `unsetLabel`, of a first choice that sets none. */
export type PickerProps = PickerBase &
  (
    | { readonly unsetLabel?: undefined; readonly onChange: (value: string) => void }
    | { readonly unsetLabel: string; readonly onChange: (value: string | undefined) => void }
  )

// The Webapp's select takes no empty value, so beside an unset choice, every choice's value is
// tagged, and the unset choice takes one no tagged value equals
const UNSET = 'unset'

function selectValue(props: PickerProps, value: string): string {
  return props.unsetLabel === undefined ? value : `=${value}`
}

function report(props: PickerProps, picked: string): void {
  if (props.unsetLabel === undefined) props.onChange(picked)
  else props.onChange(picked === UNSET ? undefined : picked.slice(1))
}

function selected(props: PickerProps): string {
  if (props.value !== undefined) return selectValue(props, props.value)
  return props.unsetLabel === undefined ? '' : UNSET
}

/**
 * A labelled picker in the Webapp's own select, disabled while it has nothing to pick.
 * @param props - The label, the picked value, the choices, the unset choice's label, and what
 *   picking one does.
 * @returns The picker.
 */
export function Picker(props: PickerProps): ReactNode {
  const { label, choices, unsetLabel } = props
  return (
    <div role="group" aria-label={label} className="ui-picker">
      <span aria-hidden="true" className="ui-picker-label">
        {label}
      </span>
      <Select
        value={selected(props)}
        onValueChange={(picked) => {
          report(props, picked)
        }}
        disabled={choices.length === 0 && unsetLabel === undefined}
      >
        <SelectTrigger aria-label={label} className="ui-picker-trigger">
          <SelectValue placeholder="…" />
        </SelectTrigger>
        <SelectContent>
          {unsetLabel === undefined ? undefined : (
            <SelectItem value={UNSET}>{unsetLabel}</SelectItem>
          )}
          {choices.map((choice) => (
            <SelectItem key={choice.value} value={selectValue(props, choice.value)}>
              {choice.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
