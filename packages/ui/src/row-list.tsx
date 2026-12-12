import { Button, EmptyState } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

import { ErrorMessage, PlaceholderLines } from './states.tsx'

const PLACEHOLDER_ROWS = 8

/** Where a paged list stands: its items so far, its request, and how to fetch more. */
export interface RowListState {
  /** The items of every page loaded so far, or undefined until the first page arrives. */
  readonly items: readonly unknown[] | undefined
  /** Whether a page of the list is being fetched. */
  readonly loading: boolean
  /** The message of the request that failed, if one did. */
  readonly error: string | undefined
  /** Fetches the next page, or undefined when the list has no more. */
  readonly loadMore: (() => void) | undefined
}

/** A paged list, the rows of its items, and what to say when it has none. */
export interface RowListProps {
  /** The list's accessible name, as "Sessions". */
  readonly label: string
  readonly list: RowListState
  /** The rows of the items, as `<li>` elements, shown once the first page arrives. */
  readonly children: ReactNode
  /** The empty state's title. */
  readonly emptyTitle: string
}

function Placeholders(): ReactNode {
  return Array.from({ length: PLACEHOLDER_ROWS }, (_, index) => (
    <li key={index} aria-hidden="true" className="ui-row">
      <PlaceholderLines />
    </li>
  ))
}

/**
 * A paged list's rows, dimmed while a page loads, with placeholder rows until the first page
 * arrives, an empty state, the failed request's message, and "Load more" while pages remain.
 * @param props - The list, its rows, and what to say when it has none.
 * @returns The list.
 */
export function RowList({ label, list, emptyTitle, children }: RowListProps): ReactNode {
  return (
    <>
      {list.error === undefined ? undefined : <ErrorMessage>{list.error}</ErrorMessage>}
      <ul
        aria-label={label}
        aria-busy={list.loading || list.items === undefined}
        className="ui-rows"
      >
        {list.items === undefined ? <Placeholders /> : children}
      </ul>
      {list.items?.length === 0 ? <EmptyState title={emptyTitle} /> : undefined}
      {list.loadMore === undefined ? undefined : (
        <Button
          variant="ghost"
          size="sm"
          className="ui-load-more"
          disabled={list.loading}
          onClick={list.loadMore}
        >
          Load more
        </Button>
      )}
    </>
  )
}
