import { RowList, SearchInput } from '@hermes-plugins/ui'
import { useState } from 'react'
import type { ReactNode } from 'react'

import { fileRows, parentFolder } from './file-rows.ts'

/** What the file list shows, and how it changes the selection and the open folder. */
export interface FileBrowserProps {
  readonly files: readonly string[]
  readonly selected: string | undefined
  readonly select: (path: string) => void
  readonly folder: string
  readonly setFolder: (folder: string) => void
}

/**
 * The vault's file list: a folder at a time, or every note matching a search.
 * @param props - The vault's files, the selected note and open folder, and their setters.
 * @returns The file list.
 */
export function FileBrowser({
  files,
  selected,
  select,
  folder,
  setFolder,
}: FileBrowserProps): ReactNode {
  const [query, setQuery] = useState('')
  const searching = query.trim() !== ''
  const rows = fileRows(files, folder, query)
  return (
    <>
      <SearchInput
        label="Find a wiki file"
        placeholder="Find a file…"
        value={query}
        onChange={setQuery}
      />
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
