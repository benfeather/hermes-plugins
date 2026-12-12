import { FilterPicker, Picker } from '@hermes-plugins/ui'
import type { ReactNode } from 'react'

/** The storage key of the filter panels' open state, which every tab shares. */
export const FILTERS_OPEN = 'honcho-browser:filters-open'

/** Which of a row's peers the sidebar's peer is, the labels of both choices, and what picking does. */
export interface DirectionPickerProps {
  /** `made` for the rows the peer made; otherwise those about the peer. */
  readonly direction: string | undefined
  readonly about: string
  readonly made: string
  /** Picks `made`, or the empty string for rows about the peer. */
  readonly pick: (direction: string) => void
}

/**
 * A filter panel's Direction picker: rows about the peer, or rows the peer made.
 * @param props - The direction, the choices' labels, and what picking one does.
 * @returns The picker.
 */
export function DirectionPicker({ direction, about, made, pick }: DirectionPickerProps): ReactNode {
  return (
    <Picker
      label="Direction"
      value={direction === 'made' ? 'made' : 'about'}
      choices={[
        { value: 'about', label: about },
        { value: 'made', label: made },
      ]}
      pick={(picked) => {
        pick(picked === 'made' ? picked : '')
      }}
    />
  )
}

/**
 * The picker for the scope (a repository or machine) a list's rows were joined to.
 * @param props - The picked scope, or undefined for all; the scopes; and what picking one does.
 * @returns The picker.
 */
export function ScopeFilter({
  scope,
  scopes,
  pick,
}: {
  readonly scope: string | undefined
  readonly scopes: readonly string[]
  readonly pick: (scope: string | undefined) => void
}): ReactNode {
  return (
    <FilterPicker
      label="Scope"
      value={scope}
      allLabel="All scopes"
      choices={scopes.map((name) => ({ value: name, label: name }))}
      pick={pick}
    />
  )
}
