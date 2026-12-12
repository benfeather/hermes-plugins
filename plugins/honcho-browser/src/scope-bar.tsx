import { Picker } from '@hermes-plugins/ui'
import type { Choice } from '@hermes-plugins/ui'
import type { ReactNode } from 'react'

/** The scope bar's workspace and peer, the choices of each, and what picking one does. */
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
        onChange={props.pickWorkspace}
      />
      <Picker label="Peer" value={props.peer} choices={props.peers} onChange={props.pickPeer} />
    </div>
  )
}
