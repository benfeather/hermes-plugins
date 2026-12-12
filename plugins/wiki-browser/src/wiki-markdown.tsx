import { Markdown } from '@hermes-plugins/ui'
import type { ReactNode } from 'react'

import { resolveNote } from './resolve-note.ts'
import { rewriteWikilinks, stripFrontmatter } from './wikilinks.ts'

/** What a note's links need to open the notes they name. */
export interface NoteLinks {
  readonly current: string
  readonly files: readonly string[]
  readonly openNote: (path: string) => void
}

/**
 * A note rendered as Markdown, its links to other notes opening them in the page.
 * @param props - The note's Markdown, its path, the vault's files and the callback that opens a note.
 * @returns The rendered note.
 */
export function WikiMarkdown({
  markdown,
  current,
  files,
  openNote,
}: NoteLinks & { markdown: string }): ReactNode {
  const resolveLink = (href: string): (() => void) | undefined => {
    const note = resolveNote(href, current, files)
    return note === undefined
      ? undefined
      : () => {
          openNote(note)
        }
  }
  return (
    <Markdown resolveLink={resolveLink}>{rewriteWikilinks(stripFrontmatter(markdown))}</Markdown>
  )
}
