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
 * A labelled picker in the Webapp's own select.
 * @param props - The label, the picked value, the choices and what picking one does.
 * @returns The picker.
 */
export function Picker({ label, value, choices, pick }: PickerProps): ReactNode {
  return (
    <div role="group" aria-label={label} className="honcho-browser-picker">
      <span aria-hidden="true" className="honcho-browser-picker-label">
        {label}
      </span>
      <Select value={value ?? ''} onValueChange={pick} disabled={choices.length === 0}>
        <SelectTrigger aria-label={label} className="honcho-browser-picker-trigger">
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

/** The workspace and peer every page is scoped to, and the choices for each. */
export interface ScopeBarProps {
  readonly workspace: string | undefined
  readonly workspaces: readonly Choice[]
  readonly pickWorkspace: (key: string) => void
  readonly peer: string | undefined
  readonly peers: readonly Choice[]
  readonly pickPeer: (peer: string) => void
}

/**
 * The scope bar: a workspace picker and a peer picker, shown on every page.
 * @param props - The picks, their choices and what picking does.
 * @returns The two pickers.
 */
export function ScopeBar(props: ScopeBarProps): ReactNode {
  return (
    <div className="honcho-browser-scope">
      <Picker
        label="Workspace"
        value={props.workspace}
        choices={props.workspaces}
        pick={props.pickWorkspace}
      />
      <Picker label="Peer" value={props.peer} choices={props.peers} pick={props.pickPeer} />
    </div>
  )
}
