/** One workspace of the fake backend: its entry and its peers' IDs. */
export interface FakeWorkspace {
  readonly key: string
  readonly label: string
  readonly defaultPeer: string | null
  readonly peers: readonly string[]
}

/** The plugin's backend in memory, answering `rest` the way its dashboard API does. */
export interface FakeBackend {
  readonly rest: (path: string) => Promise<unknown>
  /** Every path `rest` was asked for, in order. */
  readonly requests: string[]
  /** Makes every request whose path starts with a prefix fail with a message. */
  readonly failures: Map<string, string>
  /** Holds back the answer to a request for a path until its promise settles. */
  readonly delays: Map<string, Promise<void>>
}

/**
 * Builds a fake backend over some workspaces, which a test may make fail between requests.
 * @param workspaces - The workspaces, in the order the backend lists them.
 * @returns The backend's `rest`, its request log, its failures and its delays.
 */
export function fakeBackend(workspaces: readonly FakeWorkspace[]): FakeBackend {
  const requests: string[] = []
  const failures = new Map<string, string>()
  const delays = new Map<string, Promise<void>>()
  const rest = async (path: string): Promise<unknown> => {
    requests.push(path)
    await (delays.get(path) ?? Promise.resolve())
    const failure = [...failures].find(([prefix]) => path.startsWith(prefix))
    if (failure) throw new Error(failure[1])
    const url = new URL(path, 'http://backend')
    if (url.pathname === '/workspaces') {
      return {
        workspaces: workspaces.map(({ key, label, defaultPeer }) => ({ key, label, defaultPeer })),
      }
    }
    const workspace = workspaces.find((w) => w.key === url.searchParams.get('workspace'))
    if (url.pathname !== '/peers' || !workspace) throw new Error(`No route for ${path}`)
    const peers = workspace.peers.map((id) => ({ id, default: id === workspace.defaultPeer }))
    return { peers, nextCursor: null }
  }
  return { rest, requests, failures, delays }
}
