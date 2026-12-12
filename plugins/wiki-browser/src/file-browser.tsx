import { RowList, SearchInput } from '@hermes-plugins/ui'
import type { ReactNode } from 'react'

import { fileRows, parentFolder } from './file-rows.ts'

/** The file search's text, and what typing does. */
export interface FileSearchProps {
  readonly query: string
  readonly setQuery: (query: string) => void
}

/**
 * The search box that heads the file list, which shows every note matching it.
 * @param props - The search's text, and what typing does.
 * @returns The search box.
 */
export function FileSearch({ query, setQuery }: FileSearchProps): ReactNode {
  return <SearchInput label="Find a wiki file" value={query} onChange={setQuery} />
}

/** What the file list shows, and how it changes the selection and the open folder. */
export interface FileBrowserProps {
  readonly files: readonly string[]
  /** The file search's text, which lists every matching note in place of the open folder. */
  readonly query: string
  readonly selected: string | undefined
  readonly select: (path: string) => void
  readonly folder: string
  readonly setFolder: (folder: string) => void
}

/**
 * The vault's file list: a folder at a time, or every note matching the file search.
 * @param props - The vault's files, the search, the selected note and open folder, and their
 *   setters.
 * @returns The file list.
 */
export function FileBrowser({
  files,
  query,
  selected,
  select,
  folder,
  setFolder,
}: FileBrowserProps): ReactNode {
  const searching = query.trim() !== ''
  const rows = fileRows(files, folder, query)
  return (
    <>
      {!searching && folder && (
        <button
          type="button"
          className="ui-row"
          onClick={() => {
            setFolder(parentFolder(folder))
          }}
        >
          ↑ Parent folder
        </button>
      )}
      <RowList
        label="Files"
        list={{ items: rows, loading: false, error: undefined, loadMore: undefined }}
        emptyTitle="No files found."
      >
        {rows.map((row) => (
          <li key={row.path}>
            <button
              type="button"
              aria-current={row.path === selected ? 'true' : undefined}
              className="ui-row wiki-browser-file"
              onClick={() => {
                if (row.folder) setFolder(row.path)
                else select(row.path)
              }}
            >
              {searching ? row.path : row.path.slice(folder.length)}
            </button>
          </li>
        ))}
      </RowList>
    </>
  )
}
