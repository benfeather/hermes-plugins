import { ContentColumn, StatusMessage, useStoredFlag } from '@hermes-plugins/ui'
import { useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'

import type { Backend } from './backend.ts'
import type { HistoryMode, Scope, SearchView } from './location.ts'
import { dayRange, query } from './paths.ts'
import { dataOf, usePages, useResource } from './request.ts'
import { sessionChoice } from './session-choice.ts'
import { DEFAULT_LIMIT, SearchFilters } from './search-filters.tsx'
import { HighlightToggle, SearchOutcome } from './search-results.tsx'
import type { LastSearch } from './search-results.tsx'

const HIGHLIGHT = 'honcho-browser:search-highlight'

/** The Search page's scope, view, and what changing the view or opening a result does. */
export interface SearchPageProps {
  readonly backend: Backend
  /** The picked workspace and peer, or undefined until both are known. */
  readonly scope: Scope | undefined
  readonly view: SearchView
  readonly change: (view: SearchView, mode?: HistoryMode) => void
  /** Opens a session on the Sessions tab, with one of its messages highlighted. */
  readonly openSession: (session: string, message: string) => void
}

function searchPath({ workspace, peer }: Scope, view: SearchView, q: string): string {
  const { session, scope, from, to, limit = DEFAULT_LIMIT } = view
  const params = {
    workspace,
    peer,
    q,
    session,
    scope,
    ...dayRange(from, to),
    limit,
  }
  return `/search?${query(params)}`
}

function lastSearch(backend: Backend, { workspace, peer }: Scope): LastSearch | undefined {
  const sent = backend.search.last()
  if (sent === undefined) return undefined
  const params = new URLSearchParams(sent.path.slice(sent.path.indexOf('?') + 1))
  if (params.get('workspace') !== workspace || params.get('peer') !== peer) return undefined
  return { sent, q: params.get('q') ?? '' }
}

interface SearchState {
  readonly search: LastSearch | undefined
  /** Whether the view's filters differ from the last search's. */
  readonly filtersChanged: boolean
  /** Searches for the query in the view's box, unless it is blank. */
  readonly submit: () => void
}

function searchState(backend: Backend, scope: Scope | undefined, view: SearchView): SearchState {
  const search = scope === undefined ? undefined : lastSearch(backend, scope)
  return {
    search,
    filtersChanged:
      scope !== undefined &&
      search !== undefined &&
      searchPath(scope, view, search.q) !== search.sent.path,
    submit: () => {
      const q = view.q?.trim() ?? ''
      if (scope !== undefined && q) backend.search.submit(searchPath(scope, view, q))
    },
  }
}

/**
 * The Search page: a query box with its filters, which stay put above a scrolling table of the peer's messages that best
 * match the last query submitted. Typing or filtering searches nothing: Honcho's search costs an
 * embedding per call, so it runs only on Enter.
 * @param props - The scope, the view, and what changing the view or opening a result does.
 * @returns The page.
 */
export function SearchPage({
  backend,
  scope,
  view,
  change,
  openSession,
}: SearchPageProps): ReactNode {
  const { store } = backend
  useSyncExternalStore(store.subscribe, store.version)
  const [highlight, setHighlight] = useStoredFlag(HIGHLIGHT)
  const sessions = usePages(
    store,
    backend.sessions,
    scope === undefined ? '' : `/sessions?${query({ ...scope })}`,
    true,
  )
  const scopes = useResource(
    store,
    backend.scopes,
    scope === undefined ? '' : `/scopes?${query({ workspace: scope.workspace })}`,
  )
  const { search, filtersChanged, submit } = searchState(backend, scope, view)
  return (
    <div className="honcho-browser-search-page">
      <div className="honcho-browser-search-bar">
        <ContentColumn>
          <div className="honcho-browser-search-row">
            <SearchFilters
              view={view}
              sessions={(sessions.items ?? []).map((session) => sessionChoice(session))}
              scopes={dataOf(scopes) ?? []}
              type={(q) => {
                change({ ...view, q: q || undefined }, 'replace')
              }}
              filter={(next) => {
                change(next, 'replace')
              }}
              submit={submit}
            />
            <HighlightToggle on={highlight} set={setHighlight} />
          </div>
        </ContentColumn>
      </div>
      <div className="honcho-browser-search-results">
        <ContentColumn>
          {filtersChanged && (
            <StatusMessage tone="danger">
              Filters changed: press Enter to search again.
            </StatusMessage>
          )}
          <SearchOutcome search={search} highlight={highlight} openSession={openSession} />
        </ContentColumn>
      </div>
    </div>
  )
}
