import { Picker } from '@hermes-plugins/ui'
import type { ReactNode } from 'react'

/** The storage key of the filter panels' open state, which every tab shares. */
export const FILTERS_OPEN = 'honcho-browser:filters-open'

/** The Direction picker's direction, its two choices' labels, and what picking one does. */
export interface DirectionPickerProps {
  /** `made` for the rows the peer made; otherwise those about the peer. */
  readonly direction: string | undefined
  readonly about: string
  readonly made: string
  /** Picks `made`, or undefined for rows about the peer. */
  readonly pick: (direction: 'made' | undefined) => void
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
      value={direction === 'made' ? 'made' : undefined}
      unsetLabel={about}
      choices={[{ value: 'made', label: made }]}
      onChange={(picked) => {
        pick(picked === 'made' ? picked : undefined)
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
    <Picker
      label="Scope"
      value={scope}
      unsetLabel="All scopes"
      choices={scopes.map((name) => ({ value: name, label: name }))}
      onChange={pick}
    />
  )
}
