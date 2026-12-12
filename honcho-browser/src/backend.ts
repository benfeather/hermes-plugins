// The page's cache of backend responses: each path is fetched once, kept until refresh, and shown
// stale while a refresh refetches it, so nothing flashes blank.
import {
  parseConclusionDetail,
  parseConclusions,
  parseDreamDetail,
  parseDreams,
  parsePeers,
  parseProfile,
  parseScopes,
  parseSearchResults,
  parseSessionPage,
  parseSessions,
  parseSummaries,
  parseWorkspaces,
} from './api.ts'
import type {
  ConclusionDetail,
  ConclusionRow,
  DreamDetail,
  DreamRow,
  Page,
  SearchResult,
  Profile,
  SessionPage,
  SessionRow,
  Workspace,
} from './api.ts'

/** A finished request: its parsed data, or the message of the error that stopped it. */
export type BackendResponse<T> = { readonly data: T } | { readonly error: string }

/** The Webapp's fetch for the plugin's backend. */
export type Rest = (path: string) => Promise<unknown>

/** A cached response, and whether it was fetched since the last refresh. */
export interface Cached<T> {
  readonly response: BackendResponse<T>
  readonly fresh: boolean
}

/** One kind of backend response, cached by path. */
export interface Resource<T> {
  /** The latest response for a path, fresh or from before the last refresh. */
  readonly read: (path: string) => Cached<T> | undefined
  /**
   * Fetches a path for a refresh generation, unless that generation already has its response or a
   * request for it in hand. An answer older than the path's latest is dropped.
   */
  readonly request: (path: string, generation: number) => void
}

/** What every resource shares: the refresh generation, and who to tell when a response lands. */
export interface Store {
  readonly subscribe: (listener: () => void) => () => void
  /** Changes whenever a response lands or the cache is refreshed. */
  readonly version: () => number
  /** Counts the refreshes: a response from an earlier generation is stale. */
  readonly generation: () => number
  /**
   * Names this store's current generation for the backend, which keeps what it gathered for a
   * search until the epoch changes. Unique to the store, so another page load starts afresh.
   */
  readonly epoch: () => string
  /** Marks every cached response stale, so each view refetches as it is next shown. */
  readonly refresh: () => void
}

/** The last request sent to a submitted route, and its response. */
export interface Submitted<T> {
  readonly path: string
  /** The response to this path, or while it loads, to the submission before it. */
  readonly response: BackendResponse<T> | undefined
  readonly loading: boolean
}

/**
 * A route that costs Honcho something per call, so it is fetched only when the user submits, and
 * only its last response is kept: a refresh leaves it be.
 */
export interface Submission<T> {
  readonly last: () => Submitted<T> | undefined
  readonly submit: (path: string) => void
}

/** The page's backend: its store, and a resource for each route. */
export interface Backend {
  readonly store: Store
  readonly workspaces: Resource<readonly Workspace[]>
  readonly peers: Resource<Page<string>>
  readonly scopes: Resource<readonly string[]>
  readonly sessions: Resource<Page<SessionRow>>
  /** A batch of sessions' short summaries, by session ID. */
  readonly summaries: Resource<ReadonlyMap<string, string | undefined>>
  /** A session's messages, page by page, with its detail on the first. */
  readonly session: Resource<SessionPage>
  readonly conclusions: Resource<Page<ConclusionRow>>
  /** A conclusion with its premises and the messages they cite. */
  readonly conclusion: Resource<ConclusionDetail>
  readonly dreams: Resource<Page<DreamRow>>
  /** A dream run with what it created and removed. */
  readonly dream: Resource<DreamDetail>
  /** The Search page's last message search. */
  readonly search: Submission<readonly SearchResult[]>
  /** A peer's own card and its representation. */
  readonly profile: Resource<Profile>
}

interface MutableStore extends Store {
  readonly changed: () => void
}

// The Webapp's transport fails a request with `<status>: <body>`, and the backend's body is
// FastAPI's `{"detail": "<message>"}`
const FAILED_RESPONSE = /^\d{3}: (?<body>[\s\S]*)$/u

function detailOf(body: string): string {
  try {
    const parsed: unknown = JSON.parse(body)
    const detail =
      typeof parsed === 'object' && parsed !== null && 'detail' in parsed
        ? parsed.detail
        : undefined
    return typeof detail === 'string' ? detail : body
  } catch {
    return body
  }
}

function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : ''
  const body = FAILED_RESPONSE.exec(message)?.groups?.['body']
  return (body === undefined ? message : detailOf(body)) || 'Honcho could not be read.'
}

function createStore(): MutableStore {
  const listeners = new Set<() => void>()
  let version = 0
  let generation = 0
  const id = crypto.randomUUID()
  const changed = (): void => {
    version += 1
    for (const listener of listeners) listener()
  }
  return {
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    version: () => version,
    generation: () => generation,
    epoch: () => `${id}.${String(generation)}`,
    changed,
    refresh: () => {
      generation += 1
      changed()
    },
  }
}

async function fetched<T>(
  rest: Rest,
  path: string,
  parse: (data: unknown) => T,
): Promise<BackendResponse<T>> {
  try {
    return { data: parse(await rest(path)) }
  } catch (error) {
    return { error: errorMessage(error) }
  }
}

function resource<T>(store: MutableStore, rest: Rest, parse: (data: unknown) => T): Resource<T> {
  const settled = new Map<string, { response: BackendResponse<T>; generation: number }>()
  const pending = new Map<string, number>()
  const load = async (path: string, generation: number): Promise<void> => {
    const response = await fetched(rest, path, parse)
    if (pending.get(path) === generation) pending.delete(path)
    if (generation >= (settled.get(path)?.generation ?? -1)) {
      settled.set(path, { response, generation })
      store.changed()
    }
  }
  return {
    read: (path) => {
      const entry = settled.get(path)
      return entry && { response: entry.response, fresh: entry.generation === store.generation() }
    },
    request: (path, generation) => {
      if (settled.get(path)?.generation === generation || pending.get(path) === generation) return
      pending.set(path, generation)
      void load(path, generation)
    },
  }
}

function submission<T>(
  store: MutableStore,
  rest: Rest,
  parse: (data: unknown) => T,
): Submission<T> {
  let last: Submitted<T> | undefined
  const load = async (sent: Submitted<T>): Promise<void> => {
    const response = await fetched(rest, sent.path, parse)
    // An answer to a submission since replaced is dropped
    if (last !== sent) return
    last = { path: sent.path, response, loading: false }
    store.changed()
  }
  return {
    last: () => last,
    submit: (path) => {
      last = { path, response: last?.response, loading: true }
      store.changed()
      void load(last)
    },
  }
}

const backends = new WeakMap<Rest, Backend>()

/**
 * The backend over the Webapp's fetch, one per fetch, so its cache outlives the page: leaving
 * Memory and coming back reopens each view without a request.
 * @param rest - The Webapp's fetch for the plugin's backend.
 * @returns The store and a cached resource for each backend route.
 */
export function backendFor(rest: Rest): Backend {
  const known = backends.get(rest)
  if (known !== undefined) return known
  const backend = createBackend(rest)
  backends.set(rest, backend)
  return backend
}

function createBackend(rest: Rest): Backend {
  const store = createStore()
  return {
    store,
    workspaces: resource(store, rest, parseWorkspaces),
    peers: resource(store, rest, parsePeers),
    scopes: resource(store, rest, parseScopes),
    sessions: resource(store, rest, parseSessions),
    summaries: resource(store, rest, parseSummaries),
    session: resource(store, rest, parseSessionPage),
    conclusions: resource(store, rest, parseConclusions),
    conclusion: resource(store, rest, parseConclusionDetail),
    dreams: resource(store, rest, parseDreams),
    dream: resource(store, rest, parseDreamDetail),
    search: submission(store, rest, parseSearchResults),
    profile: resource(store, rest, parseProfile),
  }
}
