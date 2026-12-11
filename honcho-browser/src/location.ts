import { host } from '@hermes/plugin-sdk'
import { useEffect, useState } from 'react'

/** The page's route in the Webapp's hash router. */
export const MEMORY_PATH = '/memory'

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

/** What the page shows, as its URL holds it. A pick left out falls back to its default. */
export interface MemoryLocation {
  readonly workspace: string | undefined
  readonly peer: string | undefined
  readonly tab: Tab
  readonly sessions: SessionsView
}

function read(): MemoryLocation {
  const { hash } = window.location
  const query = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : ''
  const params = new URLSearchParams(query)
  return {
    workspace: params.get('workspace') ?? undefined,
    peer: params.get('peer') ?? undefined,
    tab: TABS.find((tab) => tab === params.get('tab')) ?? 'sessions',
    sessions: Object.fromEntries(
      SESSIONS_VIEW.flatMap((name) => {
        const value = params.get(name)
        return value === null || value === '' ? [] : [[name, value]]
      }),
    ),
  }
}

function href(location: MemoryLocation): string {
  const params = new URLSearchParams()
  if (location.workspace !== undefined) params.set('workspace', location.workspace)
  if (location.peer !== undefined) params.set('peer', location.peer)
  params.set('tab', location.tab)
  for (const name of SESSIONS_VIEW) {
    const value = location.sessions[name]
    if (value !== undefined && value !== '') params.set(name, value)
  }
  return `${MEMORY_PATH}?${params.toString()}`
}

/**
 * Follows the page's URL, so a reload or a shared link reopens the same view.
 * @returns The current location, and a function that opens another.
 */
export function useMemoryLocation(): readonly [MemoryLocation, (next: MemoryLocation) => void] {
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
  const go = (next: MemoryLocation): void => {
    setLocation(next)
    host.navigate(href(next))
  }
  return [location, go] as const
}
