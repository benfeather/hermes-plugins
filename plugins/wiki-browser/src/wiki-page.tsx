import { ErrorMessage, RefreshButton, SidebarLayout, TopBar } from '@hermes-plugins/ui'
import { useState } from 'react'
import type { ReactNode } from 'react'

import { parseListing, parseNote } from './api.ts'
import type { WikiListing } from './api.ts'
import { FileBrowser, FileSearch } from './file-browser.tsx'
import { NoteView } from './note-view.tsx'
import { PendingFiles, PendingNote } from './pending-vault.tsx'
import { SetupNotice } from './setup-notice.tsx'
import { useWikiRequest } from './wiki-request.ts'
import type { WikiResponse } from './wiki-request.ts'

/** The page's one dependency: the Webapp's fetch for the plugin's backend. */
export interface WikiPageProps {
  readonly rest: (path: string) => Promise<unknown>
}

function folderOf(path: string): string {
  return path.slice(0, path.lastIndexOf('/') + 1)
}

function chooseNote(selection: string | undefined, files: readonly string[]): string | undefined {
  if (selection !== undefined && files.includes(selection)) return selection
  return files.includes('index.md') ? 'index.md' : files[0]
}

function notePath(selected: string | undefined): string {
  return selected === undefined ? '' : `/file?${new URLSearchParams({ path: selected })}`
}

// Held by the page rather than the vault, so the open note and folder outlast a refresh
interface Navigation {
  readonly selection: string | undefined
  readonly folder: string
  readonly setFolder: (folder: string) => void
  readonly openNote: (path: string) => void
  /** Whether a note was opened since the list was last shown, which a narrow page shows alone. */
  readonly noteOpen: boolean
  readonly closeNote: () => void
}

function useNavigation(): Navigation {
  const [selection, setSelection] = useState<string>()
  const [folder, setFolder] = useState('')
  const [noteOpen, setNoteOpen] = useState(false)
  const openNote = (path: string): void => {
    setSelection(path)
    setFolder(folderOf(path))
    setNoteOpen(true)
  }
  const closeNote = (): void => {
    setNoteOpen(false)
  }
  return { selection, folder, setFolder, openNote, noteOpen, closeNote }
}

interface VaultProps extends WikiPageProps {
  /** The vault's files, or undefined while its listing loads. */
  readonly files: readonly string[] | undefined
  readonly refresh: number
  readonly navigation: Navigation
}

// One layout from the first frame, its columns kept across the load: the listing and the note fill
// them in, and the note's placeholders stay up from the listing through the note
function Vault({ rest, files, refresh, navigation }: VaultProps): ReactNode {
  const { selection, folder, setFolder, openNote, noteOpen, closeNote } = navigation
  const selected = files === undefined ? undefined : chooseNote(selection, files)
  const note = useWikiRequest(rest, notePath(selected), refresh, parseNote)
  const noteLoading = files === undefined || (note === undefined && selected !== undefined)
  const [query, setQuery] = useState('')
  return (
    <SidebarLayout
      sidebar="Wiki files"
      detail="Wiki note"
      closeDetail={noteOpen ? closeNote : undefined}
      header={<FileSearch query={query} setQuery={setQuery} />}
    >
      {files === undefined ? (
        <PendingFiles />
      ) : (
        <FileBrowser
          files={files}
          query={query}
          selected={selected}
          select={openNote}
          folder={folder}
          setFolder={setFolder}
        />
      )}
      {noteLoading ? (
        <PendingNote />
      ) : (
        <NoteView
          key={selected}
          note={note}
          selected={selected}
          files={files}
          openNote={openNote}
        />
      )}
    </SidebarLayout>
  )
}

interface ListingProps extends WikiPageProps {
  readonly listing: WikiResponse<WikiListing> | undefined
  readonly refresh: number
  readonly navigation: Navigation
}

function Listing({ rest, listing, refresh, navigation }: ListingProps): ReactNode {
  if (listing === undefined) {
    return <Vault rest={rest} files={undefined} refresh={refresh} navigation={navigation} />
  }
  if ('error' in listing) return <ErrorMessage>{listing.error}</ErrorMessage>
  if ('setup' in listing.data) return <SetupNotice setup={listing.data.setup} />
  return <Vault rest={rest} files={listing.data.files} refresh={refresh} navigation={navigation} />
}

/**
 * The wiki page: a top bar over the vault's file list beside the selected note.
 * @param props - The Webapp's fetch for the plugin's backend.
 * @returns The page.
 */
export function WikiPage({ rest }: WikiPageProps): ReactNode {
  const [refresh, setRefresh] = useState(0)
  const listing = useWikiRequest(rest, '/files', refresh, parseListing)
  const navigation = useNavigation()
  return (
    <section aria-label="Wiki" className="wiki-browser" data-page-surface="">
      <TopBar title="Wiki">
        <RefreshButton
          onRefresh={() => {
            setRefresh((value) => value + 1)
          }}
        />
      </TopBar>
      <div className="wiki-browser-body">
        <Listing rest={rest} listing={listing} refresh={refresh} navigation={navigation} />
      </div>
    </section>
  )
}
