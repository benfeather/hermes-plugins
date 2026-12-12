import { host } from '@hermes/plugin-sdk'
import { useEffect, useState } from 'react'

/** The page's route in the Webapp's hash router. */
export const MEMORY_PATH = '/memory'

/** The workspace, by its opaque key, and the peer a page reads. */
export interface Scope {
  readonly workspace: string
  readonly peer: string
}

/** The page's tabs, in the tab bar's order. */
export const TABS = ['profile', 'sessions', 'conclusions', 'dreams', 'search'] as const
export type Tab = (typeof TABS)[number]

/** The Sessions page's filters and selected session, each undefined when unset. */
export interface SessionsView {
  /** The scope (a repository or machine) sessions were joined to. */
  readonly scope?: string | undefined
  /** The first and last days of the sessions' starts, as `YYYY-MM-DD`. */
  readonly from?: string | undefined
  readonly to?: string | undefined
  /** Text the session ID contains. */
  readonly q?: string | undefined
  readonly session?: string | undefined
  /** A message of the selected session to highlight, as a link from another page names it. */
  readonly message?: string | undefined
}

const SESSIONS_VIEW = ['scope', 'from', 'to', 'q', 'session', 'message'] as const
const SESSIONS_PREFIX = 'sessions.'

/** The Conclusions page's filters and selected conclusion, each undefined when unset. */
export interface ConclusionsView {
  /** `made` for the conclusions the peer made; otherwise those about the peer. */
  readonly direction?: string | undefined
  /** The reasoning level: explicit, deductive, inductive or contradiction. */
  readonly level?: string | undefined
  /** The session the conclusions were drawn in. */
  readonly session?: string | undefined
  /** The first and last days the conclusions were made, as `YYYY-MM-DD`. */
  readonly from?: string | undefined
  readonly to?: string | undefined
  /** Text the conclusion holds. */
  readonly q?: string | undefined
  readonly conclusion?: string | undefined
}

const CONCLUSIONS_VIEW = ['direction', 'level', 'session', 'from', 'to', 'q', 'conclusion'] as const
const CONCLUSIONS_PREFIX = 'conclusions.'

/** The Dreams page's filters and selected run, each undefined when unset. */
export interface DreamsView {
  /** `made` for the runs that changed the peer's own representation; otherwise those about it. */
  readonly direction?: string | undefined
  /** Honcho's dream type, as `omni` or `card_refresh`. */
  readonly type?: string | undefined
  /** The first and last days the runs started, as `YYYY-MM-DD`. */
  readonly from?: string | undefined
  readonly to?: string | undefined
  /** Text a conclusion the run created or removed holds. */
  readonly q?: string | undefined
  readonly dream?: string | undefined
}

const DREAMS_VIEW = ['direction', 'type', 'from', 'to', 'q', 'dream'] as const
const DREAMS_PREFIX = 'dreams.'
/** The Search page's query text and filters, each undefined when unset. */
export interface SearchView {
  /** The text in the search box, which is searched only once submitted. */
  readonly q?: string | undefined
  readonly session?: string | undefined
  readonly scope?: string | undefined
  /** The first and last days the messages were sent, as `YYYY-MM-DD`. */
  readonly from?: string | undefined
  readonly to?: string | undefined
  /** How many results to ask for: 10, 25, 50 or 100. */
  readonly limit?: string | undefined
}

const SEARCH_VIEW = ['q', 'session', 'scope', 'from', 'to', 'limit'] as const
const SEARCH_PREFIX = 'search.'

/** What the page shows, as its URL holds it. A pick left out falls back to its default. */
export interface MemoryLocation {
  readonly workspace: string | undefined
  readonly peer: string | undefined
  readonly tab: Tab
  readonly sessions: SessionsView
  readonly conclusions: ConclusionsView
  readonly dreams: DreamsView
  readonly search: SearchView
}

// Where the last view is kept, for a load whose URL holds none: the Webapp sends a reload of a
// plugin route to `#/`, so the URL alone cannot reopen the view
const SAVED_VIEW = 'honcho-browser:view'

/** How a change of view treats the browser's history: a new entry, or an edit of the current one. */
export type HistoryMode = 'push' | 'replace'

/** Opens another view of the page. */
export type Go = (next: MemoryLocation, mode?: HistoryMode) => void

function viewOf<N extends string>(
  params: URLSearchParams,
  names: readonly N[],
  prefix: string,
): Partial<Record<N, string>> {
  const view: Partial<Record<N, string>> = {}
  for (const name of names) {
    const value = params.get(`${prefix}${name}`)
    if (value !== null && value !== '') view[name] = value
  }
  return view
}

function setView<N extends string>(
  params: URLSearchParams,
  view: Readonly<Partial<Record<N, string | undefined>>>,
  names: readonly N[],
  prefix: string,
): void {
  for (const name of names) {
    const value = view[name]
    if (value !== undefined && value !== '') params.set(`${prefix}${name}`, value)
  }
}

function parse(query: string): MemoryLocation {
  const params = new URLSearchParams(query)
  return {
    workspace: params.get('workspace') ?? undefined,
    peer: params.get('peer') ?? undefined,
    tab: TABS.find((tab) => tab === params.get('tab')) ?? 'sessions',
    // Links from before the prefix name the Sessions view's fields bare
    sessions: {
      ...viewOf(params, SESSIONS_VIEW, ''),
      ...viewOf(params, SESSIONS_VIEW, SESSIONS_PREFIX),
    },
    conclusions: viewOf(params, CONCLUSIONS_VIEW, CONCLUSIONS_PREFIX),
    dreams: viewOf(params, DREAMS_VIEW, DREAMS_PREFIX),
    search: viewOf(params, SEARCH_VIEW, SEARCH_PREFIX),
  }
}

function viewQuery(location: MemoryLocation): string {
  const params = new URLSearchParams()
  if (location.workspace !== undefined) params.set('workspace', location.workspace)
  if (location.peer !== undefined) params.set('peer', location.peer)
  params.set('tab', location.tab)
  setView(params, location.sessions, SESSIONS_VIEW, SESSIONS_PREFIX)
  setView(params, location.conclusions, CONCLUSIONS_VIEW, CONCLUSIONS_PREFIX)
  setView(params, location.dreams, DREAMS_VIEW, DREAMS_PREFIX)
  setView(params, location.search, SEARCH_VIEW, SEARCH_PREFIX)
  return params.toString()
}

// Storage may be off (a private window, a blocked site): the page then works from the URL alone
function saved(): string | undefined {
  try {
    return window.localStorage.getItem(SAVED_VIEW) ?? undefined
  } catch {
    return undefined
  }
}

function save(location: MemoryLocation): void {
  try {
    window.localStorage.setItem(SAVED_VIEW, viewQuery(location))
  } catch {
    // Without storage, a reload reopens the page's default view
  }
}

const href = (location: MemoryLocation): string => `${MEMORY_PATH}?${viewQuery(location)}`

// Edits the current history entry, then tells the Webapp's router, which follows `popstate`
function replace(path: string): void {
  const state: unknown = window.history.state
  window.history.replaceState(state, '', `#${path}`)
  window.dispatchEvent(new PopStateEvent('popstate', { state }))
}

function read(): MemoryLocation {
  const { hash } = window.location
  const fromUrl = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : ''
  const restored = fromUrl ? undefined : saved()
  const location = parse(fromUrl || (restored ?? ''))
  if (restored !== undefined) replace(href(location))
  return location
}

/**
 * Follows the page's URL, so a link reopens the same view, and keeps the last view in storage, so
 * a reload, which reaches the page with no view in its URL, reopens it too. The URL wins when it
 * holds a view.
 * @returns The current location, and a function that opens another.
 */
export function useMemoryLocation(): readonly [MemoryLocation, Go] {
  const [location, setLocation] = useState(read)
  useEffect(() => {
    const update = (): void => {
      setLocation(read())
    }
    window.addEventListener('hashchange', update)
    return () => {
      window.removeEventListener('hashchange', update)
    }
  }, [])
  useEffect(() => {
    save(location)
  }, [location])
  const go: Go = (next, mode = 'push') => {
    setLocation(next)
    if (mode === 'replace') replace(href(next))
    else host.navigate(href(next))
  }
  return [location, go] as const
}
