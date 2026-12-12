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

/** One page of a list the backend pages through, and the cursor of the next, if any. */
export interface Page<T> {
  readonly items: readonly T[]
  readonly nextCursor: string | undefined
}

/** A session, as the Sessions sidebar lists it. */
export interface SessionRow {
  readonly id: string
  /** When it started, as an ISO 8601 time. */
  readonly createdAt: string
  /** The title of its Hermes chat, or undefined when no profile has the chat. */
  readonly title: string | undefined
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

function text(entry: unknown, name: string, what: string): string {
  const value = field(entry, name)
  if (typeof value !== 'string') throw new TypeError(`The backend sent a malformed ${what}.`)
  return value
}

function page<T>(data: unknown, name: string, read: (entry: unknown) => T): Page<T> {
  return {
    items: list(data, name).map((entry) => read(entry)),
    nextCursor: optionalText(field(data, 'nextCursor')),
  }
}

/**
 * Reads `/peers`'s response.
 * @param data - The response's parsed JSON.
 * @returns The peers' IDs and the next page's cursor.
 * @throws {TypeError} When a peer has no ID.
 */
export function parsePeers(data: unknown): Page<string> {
  return page(data, 'peers', (peer) => text(peer, 'id', 'peer'))
}

/**
 * Reads `/scopes`'s response.
 * @param data - The response's parsed JSON.
 * @returns The scopes' names.
 * @throws {TypeError} When a scope is no name.
 */
export function parseScopes(data: unknown): readonly string[] {
  return list(data, 'scopes').map((scope) => {
    if (typeof scope !== 'string') throw new TypeError('The backend sent a malformed scope.')
    return scope
  })
}

/**
 * Reads `/sessions`'s response.
 * @param data - The response's parsed JSON.
 * @returns The sessions and the next page's cursor.
 * @throws {TypeError} When a session has no ID or start.
 */
export function parseSessions(data: unknown): Page<SessionRow> {
  return page(data, 'sessions', (session) => ({
    id: text(session, 'id', 'session'),
    createdAt: text(session, 'createdAt', 'session'),
    title: optionalText(field(session, 'title')),
  }))
}

/**
 * Reads `/summaries`'s response.
 * @param data - The response's parsed JSON.
 * @returns Each session's short summary by its ID, undefined while Honcho has written none.
 * @throws {TypeError} When a summary has no session ID.
 */
export function parseSummaries(data: unknown): ReadonlyMap<string, string | undefined> {
  return new Map(
    list(data, 'summaries').map((entry) => [
      text(entry, 'id', 'summary'),
      optionalText(field(entry, 'short')),
    ]),
  )
}

/** A conclusion, as the Conclusions sidebar lists it. */
export interface ConclusionRow {
  readonly id: string
  readonly content: string
  /** Its reasoning level, as Honcho names it: explicit, deductive, inductive or contradiction. */
  readonly level: string
  /** The peer who made it, and the peer it is about. */
  readonly observer: string
  readonly observed: string
  /** The session it was drawn in, if it names one. */
  readonly sessionId: string | undefined
  /** When it was made, as an ISO 8601 time. */
  readonly createdAt: string
}

/**
 * Reads `/conclusions`'s response.
 * @param data - The response's parsed JSON.
 * @returns The conclusions and the next page's cursor.
 * @throws {TypeError} When a conclusion lacks a field its row shows.
 */
export function parseConclusions(data: unknown): Page<ConclusionRow> {
  return page(data, 'conclusions', conclusionRow)
}

function conclusionRow(entry: unknown): ConclusionRow {
  return {
    id: text(entry, 'id', 'conclusion'),
    content: text(entry, 'content', 'conclusion'),
    level: text(entry, 'level', 'conclusion'),
    observer: text(entry, 'observer', 'conclusion'),
    observed: text(entry, 'observed', 'conclusion'),
    sessionId: optionalText(field(entry, 'sessionId')),
    createdAt: text(entry, 'createdAt', 'conclusion'),
  }
}

/** A conclusion another was derived from, or undefined `found` when Honcho no longer has it. */
export interface Premise {
  readonly id: string
  readonly found: { readonly content: string; readonly level: string } | undefined
}

/** A message a conclusion cites, in its session, or undefined `found` when Honcho no longer has it. */
export interface CitedMessage {
  readonly id: string
  readonly sessionId: string
  readonly found: Omit<MessageRow, 'id'> | undefined
}

/** A conclusion's detail: the conclusion, its premises, and the messages it and its premises cite. */
export interface ConclusionDetail {
  readonly conclusion: ConclusionRow & {
    /** How many times Honcho has drawn it independently. */
    readonly timesDerived: number
  }
  readonly premises: readonly Premise[]
  readonly messages: readonly CitedMessage[]
}

function premise(entry: unknown): Premise {
  const content = field(entry, 'content')
  return {
    id: text(entry, 'id', 'premise'),
    found:
      content === null
        ? undefined
        : { content: text(entry, 'content', 'premise'), level: text(entry, 'level', 'premise') },
  }
}

function citedMessage(entry: unknown): CitedMessage {
  const content = field(entry, 'content')
  return {
    id: text(entry, 'id', 'message'),
    sessionId: text(entry, 'sessionId', 'message'),
    found: content === null ? undefined : message(entry),
  }
}

/**
 * Reads `/conclusion`'s response.
 * @param data - The response's parsed JSON.
 * @returns The conclusion, its premises and the messages they cite, each one missing as unavailable.
 * @throws {TypeError} When the conclusion, a premise or a message is malformed.
 */
export function parseConclusionDetail(data: unknown): ConclusionDetail {
  const conclusion = field(data, 'conclusion')
  const timesDerived = field(conclusion, 'timesDerived')
  if (typeof timesDerived !== 'number')
    throw new TypeError('The backend sent a malformed conclusion.')
  return {
    conclusion: { ...conclusionRow(conclusion), timesDerived },
    premises: list(data, 'premises').map((entry) => premise(entry)),
    messages: list(data, 'messages').map((entry) => citedMessage(entry)),
  }
}

/** A message of a session, as the session's detail shows it. */
export interface MessageRow {
  readonly id: string
  /** The peer who sent it. */
  readonly peer: string
  readonly content: string
  /** When it was sent, as an ISO 8601 time. */
  readonly createdAt: string
}

/** A session's own detail: its start, its summaries and its member peers. */
export interface SessionDetail {
  readonly id: string
  readonly createdAt: string
  readonly short: string | undefined
  readonly long: string | undefined
  readonly members: readonly string[]
}

/** A page of a session's messages, oldest first. The first page also holds the session's detail. */
export interface SessionPage extends Page<MessageRow> {
  readonly detail: SessionDetail | undefined
}

function message(entry: unknown): MessageRow {
  return {
    id: text(entry, 'id', 'message'),
    peer: text(entry, 'peer', 'message'),
    content: text(entry, 'content', 'message'),
    createdAt: text(entry, 'createdAt', 'message'),
  }
}

function sessionDetail(data: unknown): SessionDetail | undefined {
  const session = field(data, 'session')
  if (session === undefined) return undefined
  const summaries = field(data, 'summaries')
  return {
    id: text(session, 'id', 'session'),
    createdAt: text(session, 'createdAt', 'session'),
    short: optionalText(field(summaries, 'short')),
    long: optionalText(field(summaries, 'long')),
    members: list(data, 'members').map((member) => {
      if (typeof member !== 'string') throw new TypeError('The backend sent a malformed member.')
      return member
    }),
  }
}

/**
 * Reads `/session`'s response: a page of messages, and on the first page, the session's detail.
 * @param data - The response's parsed JSON.
 * @returns The messages, the next page's cursor and the detail, if the page has it.
 * @throws {TypeError} When a message or the detail is malformed.
 */
export function parseSessionPage(data: unknown): SessionPage {
  return { ...page(data, 'messages', message), detail: sessionDetail(data) }
}

/** A dream run, as the Dreams sidebar lists it. */
export interface DreamRow {
  readonly id: string
  /** Honcho's dream type, as `omni` or `card_refresh`, if the run names one. */
  readonly type: string | undefined
  /** The peer whose representation the run changed, and the peer it is about. */
  readonly observer: string
  readonly observed: string
  /** Running, completed, failed or interrupted. */
  readonly status: string
  /** When it started, as an ISO 8601 time. */
  readonly startedAt: string
  /** How many conclusions it created and removed. */
  readonly created: number
  readonly removed: number
}

function count(entry: unknown, name: string): number {
  const value = field(entry, name)
  if (typeof value !== 'number') throw new TypeError('The backend sent a malformed dream run.')
  return value
}

function dreamRow(entry: unknown): DreamRow {
  return {
    id: text(entry, 'id', 'dream run'),
    type: optionalText(field(entry, 'type')),
    observer: text(entry, 'observer', 'dream run'),
    observed: text(entry, 'observed', 'dream run'),
    status: text(entry, 'status', 'dream run'),
    startedAt: text(entry, 'startedAt', 'dream run'),
    created: count(entry, 'created'),
    removed: count(entry, 'removed'),
  }
}

/**
 * Reads `/dreams`'s response.
 * @param data - The response's parsed JSON.
 * @returns The dream runs and the next page's cursor.
 * @throws {TypeError} When a run lacks a field its row shows.
 */
export function parseDreams(data: unknown): Page<DreamRow> {
  return page(data, 'dreams', dreamRow)
}

/** Whether a conclusion a run names is still held, removed by a later run, or gone. */
export type DreamStatus = 'current' | 'removed' | 'unavailable'
const DREAM_STATUSES: readonly DreamStatus[] = ['current', 'removed', 'unavailable']

/** A conclusion a run names, its content undefined when it is unavailable. */
export interface DreamConclusion {
  readonly id: string
  readonly content: string | undefined
  readonly level: string | undefined
  readonly status: DreamStatus
  /** The run that removed it, when its status is `removed`. */
  readonly removedInRun: string | undefined
}

/** A conclusion a run removed, as it read when removed, and the one that replaced it, if any. */
export interface RemovedConclusion {
  readonly id: string
  readonly content: string
  readonly level: string | undefined
  readonly replacedBy: string | undefined
}

/** A dream run's detail: the run, what it created with the premises of each, and what it removed. */
export interface DreamDetail {
  readonly dream: DreamRow & {
    /** What scheduled it, as `document_threshold` or `manual`. */
    readonly trigger: string | undefined
    readonly finishedAt: string | undefined
  }
  readonly created: readonly {
    readonly conclusion: DreamConclusion
    readonly premises: readonly DreamConclusion[]
  }[]
  readonly removed: readonly RemovedConclusion[]
}

function dreamConclusion(entry: unknown): DreamConclusion {
  const status = DREAM_STATUSES.find((known) => known === field(entry, 'status'))
  if (status === undefined) throw new TypeError('The backend sent a malformed dream conclusion.')
  return {
    id: text(entry, 'id', 'dream conclusion'),
    content: optionalText(field(entry, 'content')),
    level: optionalText(field(entry, 'level')),
    status,
    removedInRun: optionalText(field(entry, 'removedInRun')),
  }
}

/**
 * Reads `/dream`'s response.
 * @param data - The response's parsed JSON.
 * @returns The run, the conclusions it created with their premises, and those it removed.
 * @throws {TypeError} When the run or a conclusion it names is malformed.
 */
export function parseDreamDetail(data: unknown): DreamDetail {
  const dream = field(data, 'dream')
  return {
    dream: {
      ...dreamRow(dream),
      trigger: optionalText(field(dream, 'trigger')),
      finishedAt: optionalText(field(dream, 'finishedAt')),
    },
    created: list(data, 'created').map((entry) => ({
      conclusion: dreamConclusion(field(entry, 'conclusion')),
      premises: list(entry, 'premises').map((source) => dreamConclusion(source)),
    })),
    removed: list(data, 'removed').map((entry) => ({
      id: text(entry, 'id', 'removed conclusion'),
      content: text(entry, 'content', 'removed conclusion'),
      level: optionalText(field(entry, 'level')),
      replacedBy: optionalText(field(entry, 'replacedBy')),
    })),
  }
}

/** A message a search found, as the Search page's table shows it. */
export interface SearchResult extends MessageRow {
  readonly sessionId: string
  /** The title of its session's Hermes chat, or undefined when no profile has the chat. */
  readonly title: string | undefined
}

/**
 * Reads `/search`'s response.
 * @param data - The response's parsed JSON.
 * @returns The messages found, most relevant first.
 * @throws {TypeError} When a message is malformed.
 */
export function parseSearchResults(data: unknown): readonly SearchResult[] {
  return list(data, 'messages').map((entry) => {
    const { id, peer, content, createdAt } = message(entry)
    const sessionId = text(entry, 'sessionId', 'message')
    return { id, peer, content, createdAt, sessionId, title: optionalText(field(entry, 'title')) }
  })
}

/** A peer's profile: the facts of its own card and its rendered representation, each maybe empty. */
export interface Profile {
  readonly card: readonly string[]
  readonly representation: string
}

/**
 * Reads `/profile`'s response.
 * @param data - The response's parsed JSON.
 * @returns The card's facts and the representation's text.
 * @throws {TypeError} When a fact or the representation is not text.
 */
export function parseProfile(data: unknown): Profile {
  const representation = field(data, 'representation')
  if (typeof representation !== 'string') {
    throw new TypeError('The backend sent a malformed representation.')
  }
  return {
    card: list(data, 'card').map((fact) => {
      if (typeof fact !== 'string') throw new TypeError('The backend sent a malformed card.')
      return fact
    }),
    representation,
  }
}
