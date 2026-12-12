import { useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'

import type { Backend } from './backend.ts'
import type { HistoryMode, SearchView } from './location.ts'
import { dayRange, query } from './paths.ts'
import { usePages, useResource } from './request.ts'
import { sessionChoice } from './session-choice.ts'
import { DEFAULT_LIMIT, SearchFilters } from './search-filters.tsx'
import { HighlightToggle, SearchOutcome } from './search-results.tsx'
import type { LastSearch } from './search-results.tsx'
import { useStoredFlag } from './stored-flag.ts'

const HIGHLIGHT = 'honcho-browser:search-highlight'

/** The Search page's scope, view, and what changing the view or opening a result does. */
export interface SearchPageProps {
  readonly backend: Backend
  /** The picked workspace's key and peer, or undefined until they are known. */
  readonly workspace: string | undefined
  readonly peer: string | undefined
  readonly view: SearchView
  readonly change: (view: SearchView, mode?: HistoryMode) => void
  /** Opens a session on the Sessions tab, with one of its messages highlighted. */
  readonly openSession: (session: string, message: string) => void
}

function searchPath(workspace: string, peer: string, view: SearchView, q: string): string {
  const { session, scope, from, to, limit = DEFAULT_LIMIT } = view
  const params = { workspace, peer, q, session, scope, ...dayRange(from, to), limit }
  return `/search?${query(params)}`
}

function lastSearch(
  backend: Backend,
  workspace: string | undefined,
  peer: string | undefined,
): LastSearch | undefined {
  const sent = backend.search.last()
  if (sent === undefined) return undefined
  const params = new URLSearchParams(sent.path.slice(sent.path.indexOf('?') + 1))
  if (params.get('workspace') !== workspace || params.get('peer') !== peer) return undefined
  return { sent, q: params.get('q') ?? '' }
}

/**
 * The Search page: a query box with its filters, and a table of the peer's messages that best
 * match the last query submitted. Typing or filtering searches nothing: Honcho's search costs an
 * embedding per call, so it runs only on Enter.
 * @param props - The scope, the view, and what changing the view or opening a result does.
 * @returns The page.
 */
export function SearchPage({
  backend,
  workspace,
  peer,
  view,
  change,
  openSession,
}: SearchPageProps): ReactNode {
  const { store } = backend
  useSyncExternalStore(store.subscribe, store.version)
  const [highlight, setHighlight] = useStoredFlag(HIGHLIGHT)
  const known = workspace !== undefined && peer !== undefined
  const sessions = usePages(
    store,
    backend.sessions,
    known ? `/sessions?${query({ workspace, peer })}` : '',
    true,
  )
  const scopes = useResource(
    store,
    backend.scopes,
    workspace === undefined ? '' : `/scopes?${query({ workspace })}`,
  )
  const search = lastSearch(backend, workspace, peer)
  const filtersChanged =
    known &&
    search !== undefined &&
    searchPath(workspace, peer, view, search.q) !== search.sent.path
  const submit = (next: SearchView): void => {
    const q = next.q?.trim() ?? ''
    if (known && q) backend.search.submit(searchPath(workspace, peer, next, q))
  }
  return (
    <div className="honcho-browser-search-page">
      <div className="honcho-browser-search-bar">
        <SearchFilters
          view={view}
          sessions={(sessions.items ?? []).map((session) => sessionChoice(session))}
          scopes={scopes !== undefined && 'data' in scopes ? scopes.data : []}
          type={(q) => {
            change({ ...view, q: q || undefined }, 'replace')
          }}
          filter={(next) => {
            change(next, 'replace')
          }}
          submit={() => {
            submit(view)
          }}
        />
        <HighlightToggle on={highlight} set={setHighlight} />
      </div>
      {filtersChanged && (
        <p role="status" className="honcho-browser-status">
          Filters changed: press Enter to search again.
        </p>
      )}
      <SearchOutcome search={search} highlight={highlight} openSession={openSession} />
    </div>
  )
}
