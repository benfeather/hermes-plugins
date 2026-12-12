import type { Workspace } from './api.ts'
import type { Backend } from './backend.ts'
import type { Go, MemoryLocation } from './location.ts'
import { dataOf, errorOf, usePages, useResource } from './request.ts'
import type { Choice, ScopeBarProps } from './scope-bar.tsx'

/** The workspace and peer the page is scoped to, as the scope bar shows them. */
export interface Scope {
  readonly bar: ScopeBarProps
  /** The picked workspace's key and peer, once both are known. */
  readonly workspace: string | undefined
  readonly peer: string | undefined
  /** The message of a failed workspace or peer request. */
  readonly error: string | undefined
}

function peersPath(workspace: string | undefined): string {
  return workspace === undefined ? '' : `/peers?${new URLSearchParams({ workspace })}`
}

// Until the peers load, the picked peer stands alone, so the picker shows it at once
function peerChoices(peers: readonly string[] | undefined, peer: string | undefined): Choice[] {
  const shown = peers ?? (peer === undefined ? [] : [peer])
  return shown.map((id) => ({ value: id, label: id }))
}

function pickedWorkspace(
  workspaces: readonly Workspace[],
  key: string | undefined,
): Workspace | undefined {
  return workspaces.find((w) => w.key === key) ?? workspaces[0]
}

/**
 * Resolves the URL's picks against the backend: a workspace it no longer lists falls back to the
 * first, and an unpicked peer to the workspace's default. The peer picker offers every peer, reading
 * each page of them.
 * @param backend - The page's backend.
 * @param location - The page's location.
 * @param go - Opens another location.
 * @returns The scope.
 */
export function useScope(backend: Backend, location: MemoryLocation, go: Go): Scope {
  const listing = useResource(backend.store, backend.workspaces, '/workspaces')
  const workspaces = dataOf(listing) ?? []
  const picked = pickedWorkspace(workspaces, location.workspace)
  const workspace = picked?.key
  const peerList = usePages(backend.store, backend.peers, peersPath(workspace), true)
  // While another workspace's peers load, the list kept is the last workspace's
  const peers = peerList.current ? peerList.items : undefined
  const peer = location.peer ?? picked?.defaultPeer ?? peers?.[0]
  return {
    workspace,
    peer,
    error: errorOf(listing) ?? peerList.error,
    bar: {
      workspace,
      workspaces: workspaces.map((w) => ({ value: w.key, label: w.label })),
      pickWorkspace: (key) => {
        go({
          ...location,
          workspace: key,
          peer: undefined,
          sessions: {},
          conclusions: {},
          dreams: {},
        })
      },
      peer,
      peers: peerChoices(peers, peer),
      pickPeer: (id) => {
        go({
          ...location,
          workspace,
          peer: id,
          sessions: { ...location.sessions, session: undefined },
          // A session filter names one of the last peer's sessions
          conclusions: { ...location.conclusions, session: undefined, conclusion: undefined },
          dreams: { ...location.dreams, dream: undefined },
        })
      },
    },
  }
}
