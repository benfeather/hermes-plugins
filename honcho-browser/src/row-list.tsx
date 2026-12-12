import { Button, EmptyState, Skeleton } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

import type { PagedList } from './request.ts'

const PLACEHOLDER_ROWS = 8

function Placeholders(): ReactNode {
  return Array.from({ length: PLACEHOLDER_ROWS }, (_, index) => (
    <li key={index} aria-hidden="true" className="honcho-browser-row">
      <Skeleton className="honcho-browser-skeleton-title" />
      <Skeleton className="honcho-browser-skeleton-meta" />
    </li>
  ))
}

/** A sidebar's paged list, how to show its rows, and what to say when it has none. */
export interface RowListProps<T> {
  /** The list's accessible name, as "Sessions". */
  readonly label: string
  readonly list: PagedList<T, unknown>
  /** The rows of the items, shown once the first page arrives. */
  readonly children: ReactNode
  /** Whether any filter narrows the list, which picks the empty state's title. */
  readonly filtered: boolean
  readonly empty: { readonly filtered: string; readonly unfiltered: string }
}

/**
 * A sidebar's list: its rows, dimmed while a page loads, placeholder rows until the first page
 * arrives, an empty state, the failed request's message, and "Load more" while pages remain.
 * @param props - The list, its rows, and what to say when it has none.
 * @returns The list.
 */
export function RowList<T>({ label, list, filtered, empty, children }: RowListProps<T>): ReactNode {
  return (
    <>
      {list.error === undefined ? undefined : (
        <p role="alert" className="honcho-browser-status">
          {list.error}
        </p>
      )}
      <ul
        aria-label={label}
        aria-busy={list.loading || list.items === undefined}
        className="honcho-browser-rows"
      >
        {list.items === undefined ? <Placeholders /> : children}
      </ul>
      {list.items?.length === 0 ? (
        <EmptyState title={filtered ? empty.filtered : empty.unfiltered} />
      ) : undefined}
      {list.loadMore === undefined ? undefined : (
        <Button
          variant="ghost"
          size="sm"
          className="honcho-browser-more"
          disabled={list.loading}
          onClick={list.loadMore}
        >
          Load more
        </Button>
      )}
    </>
  )
}
