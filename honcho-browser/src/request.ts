import { useEffect, useState, useSyncExternalStore } from 'react'

import type { Page } from './api.ts'
import type { BackendResponse, Resource, Store } from './backend.ts'

// Re-renders as responses land, and fetches the wanted path for the current refresh generation
function useRequest<T>(store: Store, resource: Resource<T>, wanted: string | undefined): void {
  useSyncExternalStore(store.subscribe, store.version)
  const generation = store.generation()
  useEffect(() => {
    if (wanted !== undefined) resource.request(wanted, generation)
  }, [resource, wanted, generation])
}

/**
 * The data a response holds, if it holds any.
 * @param response - A response, or undefined while there is none.
 * @returns Its data, or undefined while there is none or when it failed.
 */
export function dataOf<T>(response: BackendResponse<T> | undefined): T | undefined {
  return response !== undefined && 'data' in response ? response.data : undefined
}

/**
 * The message of a failed response.
 * @param response - A response, or undefined while there is none.
 * @returns Its error's message, or undefined unless it failed.
 */
export function errorOf(response: BackendResponse<unknown> | undefined): string | undefined {
  return response !== undefined && 'error' in response ? response.error : undefined
}

/**
 * Shows a path's cached response, fetching it when it has none since the last refresh. During a
 * refresh, the path's old response stays.
 * @param store - The page's store.
 * @param resource - The resource the path belongs to.
 * @param path - The path to show, or empty to show nothing.
 * @returns The path's response, or undefined while it has none.
 */
export function useResource<T>(
  store: Store,
  resource: Resource<T>,
  path: string,
): BackendResponse<T> | undefined {
  const cached = path ? resource.read(path) : undefined
  useRequest(store, resource, path && !(cached?.fresh ?? false) ? path : undefined)
  return cached?.response
}

/** A paged list as a view shows it. */
export interface PagedList<T, P = Page<T>> {
  /** The list's first page, which some routes extend with what the list belongs to. */
  readonly first: P | undefined
  /** The items of every page loaded so far, or undefined until the first page arrives. */
  readonly items: readonly T[] | undefined
  /** The message of the request that failed, if one did. */
  readonly error: string | undefined
  /** Whether the items are this list's, rather than the last list's kept while this one loads. */
  readonly current: boolean
  /** Whether a page of the list is being fetched. */
  readonly loading: boolean
  /** Fetches the next page, or undefined when the list has no more. */
  readonly loadMore: (() => void) | undefined
}

/** The type of a page's items. */
export type ItemOf<P extends Page<unknown>> = P['items'][number]

interface Walk<T, P> {
  readonly first: P | undefined
  readonly items: T[]
  readonly error: string | undefined
  /** The first page not in the cache, or the first stale one, which is fetched next. */
  readonly wanted: string | undefined
  readonly nextCursor: string | undefined
  readonly started: boolean
}

function pagePath(base: string, cursor: string | undefined): string {
  return cursor === undefined ? base : `${base}&${new URLSearchParams({ cursor })}`
}

const NOTHING: Walk<never, never> = {
  first: undefined,
  items: [],
  error: undefined,
  wanted: undefined,
  nextCursor: undefined,
  started: false,
}

// Reads a list's first `count` pages from the cache, up to the first one it lacks
function walk<P extends Page<unknown>>(
  resource: Resource<P>,
  base: string,
  count: number,
): Walk<ItemOf<P>, P> {
  if (!base) return NOTHING
  let first: P | undefined
  const items: ItemOf<P>[] = []
  let wanted: string | undefined
  let cursor: string | undefined
  for (let index = 0; index < count; index += 1) {
    const path = pagePath(base, cursor)
    const cached = resource.read(path)
    if (cached === undefined || !cached.fresh) wanted ??= path
    if (cached === undefined)
      return { first, items, error: undefined, wanted, nextCursor: cursor, started: index > 0 }
    if ('error' in cached.response) {
      const { error } = cached.response
      return { first, items, error, wanted, nextCursor: undefined, started: true }
    }
    first ??= cached.response.data
    items.push(...cached.response.data.items)
    cursor = cached.response.data.nextCursor
    if (cursor === undefined) break
  }
  return { first, items, error: undefined, wanted, nextCursor: cursor, started: true }
}

// How many pages of a list to show: one for a new list, and one more for each `loadMore`
function usePageCount(base: string, all: boolean): readonly [number, () => void] {
  const [counts, setCounts] = useState({ base, count: 1 })
  const count = counts.base === base ? counts.count : 1
  const more = (): void => {
    setCounts({ base, count: count + 1 })
  }
  return [all ? Infinity : count, more] as const
}

// The list to show: this one once its first page is in, and until then the last one shown
function useShownBase(base: string, started: boolean): string {
  const [shown, setShown] = useState(base)
  if (started && shown !== base) setShown(base)
  return started ? base : shown
}

/**
 * Shows a cursor-paged list from the cache, fetching its pages as they are asked for. While a new
 * list loads, the last list shown stays, so nothing flashes blank.
 * @param store - The page's store.
 * @param resource - The resource the list's pages belong to.
 * @param base - The path of the list's first page, or empty to show nothing.
 * @param all - Whether to fetch every page at once, rather than one per `loadMore`.
 * @returns The list as loaded so far.
 */
export function usePages<P extends Page<unknown>>(
  store: Store,
  resource: Resource<P>,
  base: string,
  all = false,
): PagedList<ItemOf<P>, P> {
  const [count, more] = usePageCount(base, all)
  const current = walk(resource, base, count)
  const shownBase = useShownBase(base, current.started)
  const shown = shownBase === base ? current : walk(resource, shownBase, 1)
  useRequest(store, resource, current.wanted)
  return {
    first: shown.first,
    items: shown.started ? shown.items : undefined,
    error: shown.error,
    current: current.started,
    loading: current.wanted !== undefined,
    loadMore: current.nextCursor === undefined || all ? undefined : more,
  }
}
