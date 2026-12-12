import { RowList } from '@hermes-plugins/ui'
import type { ReactNode } from 'react'

import type { PagedList } from './request.ts'

/** What one row shows: a badge, its peers and date on one line, and a body below them. */
export interface RowParts {
  readonly badge: ReactNode
  readonly peers: string
  readonly date: string
  readonly body: ReactNode
}

/** A sidebar list whose rows pick an item, and what it shows of each. */
export interface PickedRowsProps<T extends { readonly id: string }> {
  /** The list's accessible name, as "Conclusions". */
  readonly label: string
  /** The data attribute that names each row's item, as `conclusion` for `data-conclusion`. */
  readonly kind: string
  readonly list: PagedList<T>
  /** Whether any filter narrows the list, which picks the empty state's title. */
  readonly filtered: boolean
  readonly empty: { readonly filtered: string; readonly unfiltered: string }
  readonly selected: string | undefined
  readonly pick: (id: string) => void
  readonly row: (item: T) => RowParts
}

/**
 * A sidebar's list of rows that each pick their item, with the picked one marked current.
 * @param props - The list, what each row shows, the picked item, and what picking does.
 * @returns The list.
 */
export function PickedRows<T extends { readonly id: string }>({
  label,
  kind,
  list,
  filtered,
  empty,
  selected,
  pick,
  row,
}: PickedRowsProps<T>): ReactNode {
  return (
    <RowList label={label} list={list} emptyTitle={filtered ? empty.filtered : empty.unfiltered}>
      {list.items?.map((item) => {
        const { badge, peers, date, body } = row(item)
        return (
          <li key={item.id}>
            <button
              type="button"
              className="ui-row"
              aria-current={item.id === selected || undefined}
              {...{ [`data-${kind}`]: item.id }}
              onClick={() => {
                pick(item.id)
              }}
            >
              <span className="honcho-browser-row-head">
                {badge}
                <span className="honcho-browser-row-meta">{peers}</span>
                <span className="honcho-browser-row-date">{date}</span>
              </span>
              {body}
            </button>
          </li>
        )
      })}
    </RowList>
  )
}
