import { Streamdown } from '@hermes/plugin-sdk'
import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'

import { resolveNote } from './resolve-note.ts'
import { rewriteWikilinks, stripFrontmatter } from './wikilinks.ts'

const noRehypePlugins: readonly unknown[] = []
const externalLink = /^(?:https?:\/\/|mailto:)/iu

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

function NoteLink({ href = '', children }: { href?: string; children?: ReactNode }): ReactNode {
  const { current, files, openNote } = useContext(NoteLinksContext)
  if (externalLink.test(href)) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className="wiki-browser-link">
        {children}
      </a>
    )
  }
  const note = resolveNote(href, current, files)
  if (note === undefined) return <span>{children}</span>
  return (
    <button
      type="button"
      className="wiki-browser-link"
      onClick={() => {
        openNote(note)
      }}
    >
      {children}
    </button>
  )
}

function ImageAlt({ alt }: { alt?: string }): ReactNode {
  return <span>{alt}</span>
}

const components = { a: NoteLink, img: ImageAlt }

/**
 * A note rendered as Markdown, its links to other notes opening them in the page.
 * @param props - The note's Markdown, its path, the vault's files and the callback that opens a note.
 * @returns The rendered note.
 */
export function WikiMarkdown({ markdown, ...links }: NoteLinks & { markdown: string }): ReactNode {
  return (
    <NoteLinksContext.Provider value={links}>
      <Streamdown
        mode="static"
        controls={false}
        parseIncompleteMarkdown={false}
        skipHtml
        rehypePlugins={noRehypePlugins}
        components={components}
      >
        {rewriteWikilinks(stripFrontmatter(markdown))}
      </Streamdown>
    </NoteLinksContext.Provider>
  )
}
