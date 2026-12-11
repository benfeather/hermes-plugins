// The backend's responses, checked at the edge so the page reads them by type.

/** A Honcho server and workspace that Hermes profiles use, as the backend names it. */
export interface Workspace {
  /** An opaque ID the backend maps to the server, workspace and credentials. */
  readonly key: string
  /** The names of the profiles that use it. */
  readonly label: string
  /** The peer the profiles speak as, which the page opens first. */
  readonly defaultPeer: string | undefined
}

/** One page of a workspace's peers. */
export interface PeerPage {
  readonly peers: readonly string[]
  readonly nextCursor: string | undefined
}

function field(data: unknown, name: string): unknown {
  const entries: [string, unknown][] =
    typeof data === 'object' && data !== null ? Object.entries(data) : []
  return entries.find(([key]) => key === name)?.[1]
}

function optionalText(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined
}

function list(data: unknown, name: string): readonly unknown[] {
  const items = field(data, name)
  if (!Array.isArray(items)) throw new TypeError(`The backend sent no list of ${name}.`)
  return items
}

/**
 * Reads `/workspaces`'s response.
 * @param data - The response's parsed JSON.
 * @returns The workspaces, in the backend's order.
 * @throws {TypeError} When an entry has no key or label.
 */
export function parseWorkspaces(data: unknown): readonly Workspace[] {
  return list(data, 'workspaces').map((entry) => {
    const key = field(entry, 'key')
    const label = field(entry, 'label')
    if (typeof key !== 'string' || typeof label !== 'string') {
      throw new TypeError('The backend sent a malformed workspace.')
    }
    return { key, label, defaultPeer: optionalText(field(entry, 'defaultPeer')) }
  })
}

/**
 * Reads `/peers`'s response.
 * @param data - The response's parsed JSON.
 * @returns The peers' IDs and the next page's cursor.
 * @throws {TypeError} When a peer has no ID.
 */
export function parsePeers(data: unknown): PeerPage {
  const peers = list(data, 'peers').map((peer) => {
    const id = field(peer, 'id')
    if (typeof id !== 'string') throw new TypeError('The backend sent a malformed peer.')
    return id
  })
  return { peers, nextCursor: optionalText(field(data, 'nextCursor')) }
}
