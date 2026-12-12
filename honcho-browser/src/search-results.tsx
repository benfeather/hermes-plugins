import { Button, Codicon, EmptyState } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

import type { SearchResult } from './api.ts'
import type { Submitted } from './backend.ts'

const SENT = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

/** The messages a search found, the words to mark, and what opening one does. */
export interface SearchResultsProps {
  readonly results: readonly SearchResult[]
  /** The query's words to mark in each message, or none while Highlight is off. */
  readonly marked: readonly string[]
  readonly loading: boolean
  /** Opens a session on the Sessions tab, with one of its messages highlighted. */
  readonly openSession: (session: string, message: string) => void
}

function escaped(word: string): string {
  return word.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`)
}

/**
 * A message's text with each of `words` marked, ignoring case.
 * @param content - The message's text.
 * @param words - The words to mark.
 * @returns The text, with a `<mark>` around each match.
 */
function Marked({
  content,
  words,
}: {
  readonly content: string
  readonly words: readonly string[]
}): ReactNode {
  if (words.length === 0) return content
  // A capturing split puts each match at an odd index
  const parts = content.split(
    new RegExp(`(${words.map((word) => escaped(word)).join('|')})`, 'giu'),
  )
  return parts.map((part, index) =>
    // oxlint-disable-next-line react/no-array-index-key -- the parts are fixed for this content
    index % 2 === 1 ? <mark key={index}>{part}</mark> : part,
  )
}

/*
 * The table of messages a search found: when each was sent, by whom, in which session, and its
 * text. Clicking a row opens its session with the message highlighted.
 * @param props - The results, the words to mark, and what opening one does.
 * @returns The table.
 */
function SearchResults({ results, marked, loading, openSession }: SearchResultsProps): ReactNode {
  return (
    <table aria-label="Search results" aria-busy={loading} className="honcho-browser-results">
      <thead>
        <tr>
          <th scope="col">Sent</th>
          <th scope="col">Peer</th>
          <th scope="col">Session</th>
          <th scope="col">Message</th>
        </tr>
      </thead>
      <tbody>
        {results.map((result) => {
          const open = (): void => {
            openSession(result.sessionId, result.id)
          }
          return (
            <tr
              key={`${result.sessionId}/${result.id}`}
              data-message={result.id}
              tabIndex={0}
              title="Open in session"
              onClick={open}
              onKeyDown={(event) => {
                if (event.key === 'Enter') open()
              }}
            >
              <td className="honcho-browser-results-date">
                {SENT.format(new Date(result.createdAt))}
              </td>
              <td>{result.peer}</td>
              <td className="honcho-browser-results-session">{result.title ?? result.sessionId}</td>
              <td className="honcho-browser-text">
                <Marked content={result.content} words={marked} />
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** The last search of the page's peer, and the query it searched for. */
export interface LastSearch {
  readonly sent: Submitted<readonly SearchResult[]>
  readonly q: string
}

/** The last search, if any, whether to mark its words, and what opening a result does. */
export interface SearchOutcomeProps {
  readonly search: LastSearch | undefined
  readonly highlight: boolean
  readonly openSession: (session: string, message: string) => void
}

/**
 * What the last search came to: a prompt before any, its error, its results, or none found.
 * @param props - The last search, whether to mark its words, and what opening a result does.
 * @returns The outcome.
 */
export function SearchOutcome({ search, highlight, openSession }: SearchOutcomeProps): ReactNode {
  if (search === undefined) {
    return (
      <EmptyState
        title="Type a query and press Enter"
        description="Each search asks Honcho once, so it runs only when you press Enter."
      />
    )
  }
  const { sent, q } = search
  if (sent.response === undefined) return <p className="honcho-browser-searching">Searching…</p>
  if ('error' in sent.response) {
    return (
      <p role="alert" className="honcho-browser-status">
        The search failed: {sent.response.error}
      </p>
    )
  }
  if (sent.response.data.length === 0 && !sent.loading) {
    return <EmptyState title={`No results for “${q}”`} description="Try other words or filters." />
  }
  return (
    <SearchResults
      results={sent.response.data}
      marked={highlight ? q.split(/\s+/u).filter(Boolean) : []}
      loading={sent.loading}
      openSession={openSession}
    />
  )
}

/**
 * The toggle that marks the query's words in the results.
 * @param props - Whether it is on, and what changing it does.
 * @returns The toggle.
 */
export function HighlightToggle({
  on,
  set,
}: {
  readonly on: boolean
  readonly set: (on: boolean) => void
}): ReactNode {
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-pressed={on}
      title="Mark the query's words in the results"
      onClick={() => {
        set(!on)
      }}
    >
      <Codicon name="symbol-color" aria-hidden="true" />
      Highlight
    </Button>
  )
}
