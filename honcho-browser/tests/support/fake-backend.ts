import { dreamOf, dreamsOf } from './fake-dreams.ts'
import type { FakeDream } from './fake-dreams.ts'

/** One message of a fake session. */
export interface FakeMessage {
  readonly id: string
  readonly peer: string
  readonly content: string
  readonly createdAt: string
}

/** One session of the fake backend: its ID, its start, its Hermes title, the scope it was joined
 * to, and its detail. */
export interface FakeSession {
  readonly id: string
  readonly createdAt: string
  readonly title?: string
  readonly scope?: string
  readonly summaries?: { readonly short?: string; readonly long?: string }
  readonly members?: readonly string[]
  /** Its messages, oldest first. */
  readonly messages?: readonly FakeMessage[]
}

/** One conclusion of the fake backend, as `/conclusions` lists it. */
export interface FakeConclusion {
  readonly id: string
  readonly content: string
  readonly level: string
  readonly observer: string
  readonly observed: string
  readonly sessionId?: string
  readonly createdAt: string
  /** The IDs of the conclusions it was derived from. */
  readonly premises?: readonly string[]
  /** The IDs of the messages it cites, each in the session it names. */
  readonly cites?: readonly string[]
  readonly timesDerived?: number
}

/** A peer's profile in the fake backend: its card's facts and its representation. */
export interface FakeProfile {
  readonly card?: readonly string[]
  readonly representation?: string
}

/** One workspace of the fake backend: its entry, its peers' IDs and each peer's sessions. */
export interface FakeWorkspace {
  readonly key: string
  readonly label: string
  readonly defaultPeer: string | null
  readonly peers: readonly string[]
  /** Each peer's sessions, newest first. */
  readonly sessions?: Readonly<Record<string, readonly FakeSession[]>>
  /** Its conclusions, newest first. */
  readonly conclusions?: readonly FakeConclusion[]
  /** Its dream runs, newest first. */
  readonly dreams?: readonly FakeDream[]
  /** Each peer's profile; a peer without one has an empty card and representation. */
  readonly profiles?: Readonly<Record<string, FakeProfile>>
}

/** The plugin's backend in memory, answering `rest` the way its dashboard API does. */
export interface FakeBackend {
  readonly rest: (path: string) => Promise<unknown>
  /** Every path `rest` was asked for, in order. */
  readonly requests: string[]
  /** Makes every request whose path starts with a prefix fail with a message. */
  readonly failures: Map<string, string>
  /** Holds back the answer to the next request for a path until its promise settles. The answer
   * is the one the backend held when the request arrived. */
  readonly delays: Map<string, Promise<void>>
}

/** The backend's page size, which the fake shares so that a test can fill more than one page. */
export const PAGE_SIZE = 50

// One page of a list, as the backend's cursor paging gives it: the cursor is the next item's index
function page<T>(items: readonly T[], cursor: string | null): [T[], string | null] {
  const start = Number(cursor ?? 0)
  const end = start + PAGE_SIZE
  return [items.slice(start, end), end < items.length ? String(end) : null]
}

const unset = (value: string | undefined): boolean => value === undefined || value === ''
const time = (instant: string | undefined): number => Date.parse(instant ?? '')

// Whether a session's title or either summary holds `text`, ignoring case, as the backend searches
function holds(session: FakeSession, text: string): boolean {
  const { title, summaries } = session
  return [title, summaries?.short, summaries?.long].some((field) =>
    (field ?? '').toLowerCase().includes(text.toLowerCase()),
  )
}

function sessionsOf(workspace: FakeWorkspace, query: URLSearchParams): unknown {
  const { scope, from, before, q } = Object.fromEntries(query)
  const found = (workspace.sessions?.[query.get('peer') ?? ''] ?? []).filter(
    (session) =>
      (unset(scope) || session.scope === scope) &&
      (unset(from) || time(session.createdAt) >= time(from)) &&
      (unset(before) || time(session.createdAt) < time(before)) &&
      (unset(q) || holds(session, q ?? '')),
  )
  const [shown, nextCursor] = page(found, query.get('cursor'))
  return {
    sessions: shown.map(({ id, createdAt, title }) => ({ id, createdAt, title: title ?? null })),
    nextCursor,
  }
}

function conclusionRow(conclusion: FakeConclusion): Record<string, unknown> {
  return {
    id: conclusion.id,
    content: conclusion.content,
    level: conclusion.level,
    observer: conclusion.observer,
    observed: conclusion.observed,
    sessionId: conclusion.sessionId ?? null,
    createdAt: conclusion.createdAt,
  }
}

function conclusionsOf(workspace: FakeWorkspace, query: URLSearchParams): unknown {
  const { peer, direction, level, session, from, before, q } = Object.fromEntries(query)
  const found = (workspace.conclusions ?? []).filter(
    (conclusion) =>
      (direction === 'made' ? conclusion.observer : conclusion.observed) === peer &&
      (unset(level) || conclusion.level === level) &&
      (unset(session) || conclusion.sessionId === session) &&
      (unset(from) || time(conclusion.createdAt) >= time(from)) &&
      (unset(before) || time(conclusion.createdAt) < time(before)) &&
      (unset(q) || conclusion.content.toLowerCase().includes((q ?? '').toLowerCase())),
  )
  const [shown, nextCursor] = page(found, query.get('cursor'))
  return {
    conclusions: shown.map((conclusion) => conclusionRow(conclusion)),
    nextCursor,
  }
}

function allSessions(workspace: FakeWorkspace): FakeSession[] {
  return Object.values(workspace.sessions ?? {}).flat()
}

function summariesOf(workspace: FakeWorkspace, query: URLSearchParams): unknown {
  const sessions = allSessions(workspace)
  return {
    summaries: query.getAll('id').map((id) => ({
      id,
      short: sessions.find((session) => session.id === id)?.summaries?.short ?? null,
    })),
  }
}

function sessionOf(workspace: FakeWorkspace, query: URLSearchParams): unknown {
  const session = allSessions(workspace).find(({ id }) => id === query.get('id'))
  if (session === undefined) throw new Error('404: {"detail": "Honcho has no such session."}')
  const cursor = query.get('cursor')
  const [messages, nextCursor] = page(session.messages ?? [], cursor)
  const shown = { messages, nextCursor }
  if (cursor !== null) return shown
  return {
    session: { id: session.id, createdAt: session.createdAt },
    summaries: { short: session.summaries?.short ?? null, long: session.summaries?.long ?? null },
    members: session.members ?? [],
    ...shown,
  }
}

// The messages a conclusion cites, each with the session it names, as `[session, message]` pairs
function cited(conclusion: FakeConclusion | undefined): [string, string][] {
  const { sessionId, cites = [] } = conclusion ?? {}
  return sessionId === undefined ? [] : cites.map((id) => [sessionId, id])
}

function citedMessage(workspace: FakeWorkspace, [sessionId, id]: [string, string]): unknown {
  const session = allSessions(workspace).find((found) => found.id === sessionId)
  const sent = session?.messages?.find((found) => found.id === id)
  return {
    id,
    sessionId,
    peer: sent?.peer ?? null,
    content: sent?.content ?? null,
    createdAt: sent?.createdAt ?? null,
  }
}

// A conclusion's detail, as the backend gives it: its premises, and the messages it and they cite
function conclusionOf(workspace: FakeWorkspace, query: URLSearchParams): unknown {
  const known = (id: string): FakeConclusion | undefined =>
    workspace.conclusions?.find((found) => found.id === id)
  const conclusion = known(query.get('id') ?? '')
  if (conclusion === undefined) throw new Error('404: {"detail": "Honcho has no such conclusion."}')
  const premises = (conclusion.premises ?? []).map((id) => ({ id, premise: known(id) }))
  const messages = [conclusion, ...premises.map(({ premise }) => premise)].flatMap((found) =>
    cited(found),
  )
  const unique = [...new Map(messages.map((pair) => [pair.join('/'), pair])).values()]
  return {
    conclusion: { ...conclusionRow(conclusion), timesDerived: conclusion.timesDerived ?? 1 },
    premises: premises.map(({ id, premise }) => ({
      id,
      content: premise?.content ?? null,
      level: premise?.level ?? null,
    })),
    messages: unique.map((pair) => citedMessage(workspace, pair)),
  }
}

// The peer's messages holding `q`, ignoring case, within the Search page's filters, as `/search`
// gives them: a stand-in for Honcho's ranked search
function searchOf(workspace: FakeWorkspace, query: URLSearchParams): unknown {
  const { peer, q = '', session, scope, from, before, limit } = Object.fromEntries(query)
  const sessions = allSessions(workspace).filter(
    (found) => (unset(session) || found.id === session) && (unset(scope) || found.scope === scope),
  )
  const messages = sessions.flatMap((found) =>
    (found.messages ?? [])
      .filter(
        (sent) =>
          sent.peer === peer &&
          sent.content.toLowerCase().includes(q.toLowerCase()) &&
          (unset(from) || time(sent.createdAt) >= time(from)) &&
          (unset(before) || time(sent.createdAt) < time(before)),
      )
      .map(({ id, peer: sender, content, createdAt }) => ({
        id,
        peer: sender,
        content,
        createdAt,
        sessionId: found.id,
        title: found.title ?? null,
      })),
  )
  return { messages: messages.slice(0, Number(limit ?? 25)) }
}

function answer(workspace: FakeWorkspace, url: URL): unknown {
  const query = url.searchParams
  if (url.pathname === '/peers') {
    const [shown, nextCursor] = page(workspace.peers, query.get('cursor'))
    return { peers: shown.map((id) => ({ id, default: id === workspace.defaultPeer })), nextCursor }
  }
  if (url.pathname === '/scopes') {
    const scopes = Object.values(workspace.sessions ?? {}).flatMap((sessions) =>
      sessions.flatMap((session) => (session.scope === undefined ? [] : [session.scope])),
    )
    return { scopes: [...new Set(scopes)] }
  }
  if (url.pathname === '/sessions') return sessionsOf(workspace, query)
  if (url.pathname === '/session') return sessionOf(workspace, query)
  if (url.pathname === '/summaries') return summariesOf(workspace, query)
  if (url.pathname === '/conclusions') return conclusionsOf(workspace, query)
  if (url.pathname === '/conclusion') return conclusionOf(workspace, query)
  if (url.pathname === '/dreams') {
    const [shown, nextCursor] = page(dreamsOf(workspace.dreams ?? [], query), query.get('cursor'))
    return { dreams: shown, nextCursor }
  }
  if (url.pathname === '/dream') return dreamOf(workspace.dreams ?? [], query.get('id') ?? '')
  if (url.pathname === '/search') return searchOf(workspace, query)
  if (url.pathname === '/profile') {
    const profile = workspace.profiles?.[query.get('peer') ?? '']
    return { card: profile?.card ?? [], representation: profile?.representation ?? '' }
  }
  throw new Error(`No route for ${url.pathname}`)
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
    const delay = delays.get(path) ?? Promise.resolve()
    delays.delete(path)
    const failure = [...failures].find(([prefix]) => path.startsWith(prefix))
    const answered = failure ? new Error(failure[1]) : answerFor(path)
    await delay
    if (answered instanceof Error) throw answered
    return answered
  }
  const answerFor = (path: string): unknown => {
    const url = new URL(path, 'http://backend')
    if (url.pathname === '/workspaces') {
      return {
        workspaces: workspaces.map(({ key, label, defaultPeer }) => ({ key, label, defaultPeer })),
      }
    }
    const workspace = workspaces.find((w) => w.key === url.searchParams.get('workspace'))
    if (!workspace) return new Error(`No workspace for ${path}`)
    try {
      return answer(workspace, url)
    } catch (error) {
      return error
    }
  }
  return { rest, requests, failures, delays }
}
