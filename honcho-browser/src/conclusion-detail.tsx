import { Button, EmptyState, Skeleton } from '@hermes/plugin-sdk'
import { useState } from 'react'
import type { ReactNode } from 'react'

import type { CitedMessage, ConclusionDetail, Premise } from './api.ts'
import type { Backend } from './backend.ts'
import { dataOf, errorOf, useResource } from './request.ts'

/** The conclusion to show, and where its links lead. */
export interface ConclusionDetailProps {
  readonly backend: Backend
  readonly workspace: string
  readonly conclusion: string
  /** Selects another conclusion, as a premise's link does. */
  readonly pick: (conclusion: string) => void
  /** Opens a session on the Sessions tab, with one of its messages highlighted. */
  readonly openSession: (session: string, message: string) => void
}

const MADE = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const UNAVAILABLE = 'Unavailable: Honcho no longer has it.'

function Premises({
  premises,
  pick,
}: {
  readonly premises: readonly Premise[]
  readonly pick: (conclusion: string) => void
}): ReactNode {
  if (premises.length === 0) return undefined
  return (
    <section aria-label="Premises" className="honcho-browser-block">
      <h3 className="honcho-browser-heading">Premises</h3>
      <ul className="honcho-browser-rows">
        {premises.map(({ id, found }) => (
          <li key={id}>
            {found === undefined ? (
              <p className="honcho-browser-row honcho-browser-row-meta">{UNAVAILABLE}</p>
            ) : (
              <button
                type="button"
                className="honcho-browser-row"
                onClick={() => {
                  pick(id)
                }}
              >
                <span className="honcho-browser-row-head">
                  <span className="honcho-browser-badge" data-level={found.level}>
                    {found.level}
                  </span>
                </span>
                <span className="honcho-browser-text">{found.content}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Source({
  message,
  openSession,
}: {
  readonly message: CitedMessage
  readonly openSession: (session: string, message: string) => void
}): ReactNode {
  const { found } = message
  if (found === undefined) {
    return (
      <article className="honcho-browser-message">
        <header className="honcho-browser-row-meta">{message.sessionId}</header>
        <p className="honcho-browser-row-meta">{UNAVAILABLE}</p>
      </article>
    )
  }
  return (
    <article className="honcho-browser-message">
      <header className="honcho-browser-row-meta">
        <span className="honcho-browser-row-title">{found.peer}</span>{' '}
        <time dateTime={found.createdAt}>{MADE.format(new Date(found.createdAt))}</time>
      </header>
      <p className="honcho-browser-text">{found.content}</p>
      <Button
        variant="link"
        size="sm"
        className="honcho-browser-open"
        onClick={() => {
          openSession(message.sessionId, message.id)
        }}
      >
        Open in session
      </Button>
    </article>
  )
}

function Sources({
  messages,
  openSession,
}: {
  readonly messages: readonly CitedMessage[]
  readonly openSession: (session: string, message: string) => void
}): ReactNode {
  return (
    <section aria-label="Source messages" className="honcho-browser-messages">
      <h3 className="honcho-browser-heading">Source messages</h3>
      {messages.length === 0 ? (
        <EmptyState title="No source messages" description="Honcho recorded none for it." />
      ) : (
        messages.map((message) => (
          <Source
            key={`${message.sessionId}/${message.id}`}
            message={message}
            openSession={openSession}
          />
        ))
      )}
    </section>
  )
}

// The detail to show: the wanted one once it is in, and until then the last one shown
function useShown(wanted: ConclusionDetail | undefined): ConclusionDetail | undefined {
  const [shown, setShown] = useState(wanted)
  if (wanted !== undefined && wanted !== shown) setShown(wanted)
  return wanted ?? shown
}

/**
 * A conclusion's detail: its content, level, direction, date and how often it was drawn, its
 * premises, and the messages it and its premises cite. While another conclusion loads, the last one
 * shown stays.
 * @param props - The conclusion, and where its links lead.
 * @returns The detail.
 */
function ConclusionDetailView({
  backend,
  workspace,
  conclusion,
  pick,
  openSession,
}: ConclusionDetailProps): ReactNode {
  const path = `/conclusion?${new URLSearchParams({ workspace, id: conclusion })}`
  const response = useResource(backend.store, backend.conclusion, path)
  const detail = useShown(dataOf(response))
  const error = errorOf(response)
  if (error !== undefined) {
    return (
      <p role="alert" className="honcho-browser-status">
        {error}
      </p>
    )
  }
  if (detail === undefined) {
    return (
      <div aria-busy="true" className="honcho-browser-session">
        <Skeleton className="honcho-browser-skeleton-title" />
        <Skeleton className="honcho-browser-skeleton-meta" />
      </div>
    )
  }
  const shown = detail.conclusion
  return (
    <div className="honcho-browser-session" aria-busy={shown.id !== conclusion}>
      <header className="honcho-browser-block">
        <p className="honcho-browser-row-head">
          <span className="honcho-browser-badge" data-level={shown.level}>
            {shown.level}
          </span>
          <span className="honcho-browser-row-meta">
            {shown.observer} → {shown.observed}
          </span>
          <time className="honcho-browser-row-date" dateTime={shown.createdAt}>
            {MADE.format(new Date(shown.createdAt))}
          </time>
        </p>
        <h2 className="honcho-browser-title honcho-browser-text">{shown.content}</h2>
        <p className="honcho-browser-row-meta">
          Derived {shown.timesDerived} {shown.timesDerived === 1 ? 'time' : 'times'}
        </p>
      </header>
      <Premises premises={detail.premises} pick={pick} />
      <Sources messages={detail.messages} openSession={openSession} />
    </div>
  )
}

/** The Conclusions page's detail pane: what it selects, if anything is selected. */
export interface ConclusionPaneProps extends Omit<
  ConclusionDetailProps,
  'workspace' | 'conclusion'
> {
  /** The picked workspace's key, or undefined until it is known. */
  readonly workspace: string | undefined
  /** The selected conclusion, or undefined when none is. */
  readonly conclusion: string | undefined
}

/**
 * The selected conclusion's detail, or a prompt to pick one.
 * @param props - The selection, and where the detail's links lead.
 * @returns The pane's content.
 */
export function ConclusionPane({
  workspace,
  conclusion,
  ...links
}: ConclusionPaneProps): ReactNode {
  if (conclusion === undefined || workspace === undefined) {
    return <EmptyState title="No conclusion selected" description="Pick a conclusion to read it." />
  }
  return <ConclusionDetailView workspace={workspace} conclusion={conclusion} {...links} />
}
