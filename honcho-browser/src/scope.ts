import { parsePeers, parseWorkspaces } from './api.ts'
import type { Workspace } from './api.ts'
import type { MemoryLocation } from './location.ts'
import { dataOf, errorOf, useBackend } from './request.ts'
import type { Choice, ScopeBarProps } from './scope-bar.tsx'

/** The workspace and peer the page is scoped to, as the scope bar shows them. */
export interface Scope {
  readonly bar: ScopeBarProps
  /** The message of a failed workspace or peer request. */
  readonly error: string | undefined
}

function peersPath(workspace: Workspace | undefined): string {
  return workspace === undefined
    ? ''
    : `/peers?${new URLSearchParams({ workspace: workspace.key })}`
}

// Until the peers load, the picked peer stands alone, so the picker shows it at once
function peerChoices(peers: readonly string[] | undefined, peer: string | undefined): Choice[] {
  const shown = peers ?? (peer === undefined ? [] : [peer])
  return shown.map((id) => ({ value: id, label: id }))
}

/**
 * Resolves the URL's picks against the backend: a workspace it no longer lists falls back to the
 * first, and an unpicked peer to the workspace's default.
 * @param rest - The Webapp's fetch for the plugin's backend.
 * @param location - The page's location.
 * @param go - Opens another location.
 * @returns The scope.
 */
export function useScope(
  rest: (path: string) => Promise<unknown>,
  location: MemoryLocation,
  go: (next: MemoryLocation) => void,
): Scope {
  const listing = useBackend(rest, '/workspaces', parseWorkspaces)
  const workspaces = dataOf(listing) ?? []
  const workspace = workspaces.find((w) => w.key === location.workspace) ?? workspaces[0]
  const peerPage = useBackend(rest, peersPath(workspace), parsePeers)
  const peers = dataOf(peerPage)?.peers
  const peer = location.peer ?? workspace?.defaultPeer ?? peers?.[0]
  return {
    error: errorOf(listing, peerPage),
    bar: {
      workspace: workspace?.key,
      workspaces: workspaces.map((w) => ({ value: w.key, label: w.label })),
      pickWorkspace: (key) => {
        go({ ...location, workspace: key, peer: undefined })
      },
      peer,
      peers: peerChoices(peers, peer),
      pickPeer: (id) => {
        go({ ...location, workspace: workspace?.key, peer: id })
      },
    },
  }
}
