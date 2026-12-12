import { Button, EmptyState } from '@hermes/plugin-sdk'
import { ErrorMessage } from '@hermes-plugins/ui'
import type { ReactNode } from 'react'

import type { WikiResponse } from './wiki-request.ts'
import { WikiMarkdown } from './wiki-markdown.tsx'

const revokeDelayMs = 1000

function downloadMarkdown(path: string, markdown: string): void {
  const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = path.slice(path.lastIndexOf('/') + 1)
  link.click()
  setTimeout(() => {
    URL.revokeObjectURL(url)
  }, revokeDelayMs)
}

/** The note to show, and what its links need to open other notes. */
export interface NoteViewProps {
  readonly note: WikiResponse<string> | undefined
  readonly selected: string | undefined
  readonly files: readonly string[]
  readonly openNote: (path: string) => void
}

function NoteStatus({ note }: Pick<NoteViewProps, 'note'>): ReactNode {
  if (note !== undefined && 'error' in note) return <ErrorMessage>{note.error}</ErrorMessage>
  return <p role="status">Loading note…</p>
}

/**
 * The selected note, with its path and a download button above it.
 * @param props - The note's response, its path, the vault's files and the callback that opens a note.
 * @returns The note's view.
 */
export function NoteView({ note, selected, files, openNote }: NoteViewProps): ReactNode {
  if (selected === undefined) {
    return <EmptyState title="There are no committed Markdown files in this vault yet." />
  }
  if (note === undefined || 'error' in note) return <NoteStatus note={note} />
  return (
    <div className="wiki-browser-note-body">
      <div className="wiki-browser-note-bar">
        <span className="wiki-browser-path">{selected}</span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            downloadMarkdown(selected, note.data)
          }}
        >
          Download Markdown
        </Button>
      </div>
      <WikiMarkdown markdown={note.data} current={selected} files={files} openNote={openNote} />
    </div>
  )
}
