import { Codicon } from '@hermes/plugin-sdk'
import { Markdown } from '@hermes-plugins/ui'
import { memo } from 'react'
import type { ReactNode } from 'react'

import type { Entry, ToolCall } from './transcript.ts'

function ToolLine({ call }: { readonly call: ToolCall }): ReactNode {
  return (
    <p className="companions-tool">
      <Codicon
        name={call.running ? 'loading' : 'tools'}
        className={call.running ? 'codicon-modifier-spin' : undefined}
        aria-hidden="true"
      />
      {call.name}
      {call.running && ' (running)'}
    </p>
  )
}

function EntryBody({ entry }: { readonly entry: Entry }): ReactNode {
  if (entry.role === 'tool') return <ToolLine call={entry} />
  if (entry.role === 'user') return <p className="companions-user">{entry.text}</p>
  return <Markdown>{entry.text}</Markdown>
}

// An entry's Markdown is parsed again only when its own text changes, not at each piece of a reply
const EntryItem = memo(function EntryItem({ entry }: { readonly entry: Entry }): ReactNode {
  return (
    <li data-role={entry.role}>
      <EntryBody entry={entry} />
    </li>
  )
})

/** The transcript's element ID, which the button that shows and hides it names. */
export const TRANSCRIPT_ID = 'companions-transcript'

/**
 * The panel of what was said in the current session, and the tools the agent called.
 * @param props - The transcript's entries, oldest first.
 * @returns The panel.
 */
export function TranscriptPanel({ entries }: { readonly entries: readonly Entry[] }): ReactNode {
  return (
    <section
      id={TRANSCRIPT_ID}
      aria-label="Transcript"
      className="companions-transcript companions-surface"
    >
      {entries.length === 0 ? (
        <p className="companions-nothing-said">Nothing said yet.</p>
      ) : (
        <ol>
          {entries.map((entry, index) => (
            // eslint-disable-next-line react/no-array-index-key -- entries are only ever added at the end
            <EntryItem key={index} entry={entry} />
          ))}
        </ol>
      )}
    </section>
  )
}
