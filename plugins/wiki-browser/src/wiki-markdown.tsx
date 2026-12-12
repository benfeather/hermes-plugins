import { Markdown } from '@hermes-plugins/ui'
import type { MarkdownLinkProps } from '@hermes-plugins/ui'
import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'

import { resolveNote } from './resolve-note.ts'
import { rewriteWikilinks, stripFrontmatter } from './wikilinks.ts'

/** What a note's links need to open the notes they name. */
export interface NoteLinks {
  readonly current: string
  readonly files: readonly string[]
  readonly openNote: (path: string) => void
}

const NoteLinksContext = createContext<NoteLinks>({
  current: '',
  files: [],
  /* v8 ignore next -- the default's callback never runs: every NoteLink renders inside WikiMarkdown's provider */
  openNote: () => {},
})

function NoteLink({ href, children }: MarkdownLinkProps): ReactNode {
  const { current, files, openNote } = useContext(NoteLinksContext)
  const note = resolveNote(href, current, files)
  if (note === undefined) return <span>{children}</span>
  return (
    <button
      type="button"
      className="ui-markdown-link wiki-browser-link"
      onClick={() => {
        openNote(note)
      }}
    >
      {children}
    </button>
  )
}

/**
 * A note rendered as Markdown, its links to other notes opening them in the page.
 * @param props - The note's Markdown, its path, the vault's files and the callback that opens a note.
 * @returns The rendered note.
 */
export function WikiMarkdown({ markdown, ...links }: NoteLinks & { markdown: string }): ReactNode {
  return (
    <NoteLinksContext.Provider value={links}>
      <Markdown localLink={NoteLink}>{rewriteWikilinks(stripFrontmatter(markdown))}</Markdown>
    </NoteLinksContext.Provider>
  )
}
