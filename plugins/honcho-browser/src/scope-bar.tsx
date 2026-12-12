import { Picker } from '@hermes-plugins/ui'
import type { Choice } from '@hermes-plugins/ui'
import type { ReactNode } from 'react'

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
