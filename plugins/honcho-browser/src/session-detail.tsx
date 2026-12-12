import { Button, EmptyState, Skeleton } from '@hermes/plugin-sdk'
import { ErrorMessage } from '@hermes-plugins/ui'
import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

import type { MessageRow, SessionDetail, SessionPage } from './api.ts'
import type { Backend } from './backend.ts'
import { usePages } from './request.ts'
import type { PagedList } from './request.ts'
import { DATE_TIME } from './dates.ts'

/** The session to show, and the message to highlight in it. */
export interface SessionDetailProps {
  readonly backend: Backend
  readonly workspace: string
  readonly session: string
  /** The session's Hermes title, as its row shows it, or undefined when it has none or is not listed. */
  readonly title: string | undefined
  /** A message to highlight and scroll to, loading pages until it is found. */
  readonly message: string | undefined
}

const PLACEHOLDER_MESSAGES = 4

function Placeholders(): ReactNode {
  return Array.from({ length: PLACEHOLDER_MESSAGES }, (_, index) => (
    <div key={index} aria-hidden="true" className="honcho-browser-message">
      <Skeleton className="ui-skeleton-meta" />
      <Skeleton className="ui-skeleton-title" />
    </div>
  ))
}

function Heading({
  detail,
  title,
}: {
  readonly detail: SessionDetail
  readonly title: string | undefined
}): ReactNode {
  const start = DATE_TIME.format(new Date(detail.createdAt))
  return (
    <header className="honcho-browser-block">
      <h2 className="honcho-browser-title">{title ?? start}</h2>
      <p className="honcho-browser-row-meta">
        {title === undefined ? undefined : <time dateTime={detail.createdAt}>{start}</time>}{' '}
        {detail.id}
      </p>
    </header>
  )
}

function Summaries({ detail }: { readonly detail: SessionDetail }): ReactNode {
  const shown = [
    ['Short summary', detail.short],
    ['Long summary', detail.long],
  ].flatMap(([label, summary]) => (summary === undefined ? [] : [{ label, summary }]))
  if (shown.length === 0) {
    return <EmptyState title="No summary yet" description="Honcho has not summarised it." />
  }
  return shown.map(({ label, summary }) => (
    <section key={label} aria-label={label} className="honcho-browser-block">
      <h3 className="honcho-browser-heading">{label}</h3>
      <p className="honcho-browser-text">{summary}</p>
    </section>
  ))
}

function Members({ members }: { readonly members: readonly string[] }): ReactNode {
  return (
    <section className="honcho-browser-block">
      <h3 className="honcho-browser-heading">Members</h3>
      <ul aria-label="Members" className="honcho-browser-members">
        {members.map((member) => (
          <li key={member}>{member}</li>
        ))}
      </ul>
    </section>
  )
}

interface MessageProps {
  readonly message: MessageRow
  readonly highlighted: boolean
}

function Message({ message, highlighted }: MessageProps): ReactNode {
  const shown = useRef<HTMLElement>(null)
  useEffect(() => {
    if (highlighted) shown.current?.scrollIntoView({ block: 'center' })
  }, [highlighted])
  return (
    <article
      ref={shown}
      data-message={message.id}
      aria-current={highlighted || undefined}
      className="honcho-browser-message"
    >
      <header className="honcho-browser-row-meta">
        <span className="honcho-browser-row-title">{message.peer}</span>{' '}
        <time dateTime={message.createdAt}>{DATE_TIME.format(new Date(message.createdAt))}</time>
      </header>
      <p className="honcho-browser-text">{message.content}</p>
    </article>
  )
}

function useSeek(list: PagedList<MessageRow, SessionPage>, message: string | undefined): void {
  const missing =
    message !== undefined &&
    list.current &&
    list.items !== undefined &&
    !list.items.some(({ id }) => id === message)
  const { loadMore, loading } = list
  useEffect(() => {
    if (missing && !loading) loadMore?.()
  }, [missing, loading, loadMore])
}

function Messages({
  list,
  message,
}: {
  readonly list: PagedList<MessageRow, SessionPage>
  readonly message: string | undefined
}): ReactNode {
  return (
    <section aria-label="Messages" aria-busy={list.loading} className="honcho-browser-messages">
      <h3 className="honcho-browser-heading">Messages</h3>
      {list.items?.length === 0 ? <EmptyState title="No messages" /> : undefined}
      {list.items === undefined ? (
        <Placeholders />
      ) : (
        list.items.map((row) => (
          <Message key={row.id} message={row} highlighted={row.id === message} />
        ))
      )}
      {list.loadMore === undefined ? undefined : (
        <Button
          variant="ghost"
          size="sm"
          className="ui-load-more"
          disabled={list.loading}
          onClick={list.loadMore}
        >
          Load more
        </Button>
      )}
    </section>
  )
}

/**
 * A session's detail, headed by its title, or by its start when it has none: its short and long summaries, its member peers, and its messages oldest
 * first, 50 at a time. While another session loads, the last one shown stays.
 * @param props - The session, and the message to highlight in it.
 * @returns The detail.
 */
export function SessionDetailView({
  backend,
  workspace,
  session,
  title,
  message,
}: SessionDetailProps): ReactNode {
  const base = `/session?${new URLSearchParams({ workspace, id: session })}`
  const list = usePages(backend.store, backend.session, base)
  useSeek(list, message)
  const detail = list.first?.detail
  if (list.error !== undefined) {
    return <ErrorMessage>{list.error}</ErrorMessage>
  }
  return (
    <div className="honcho-browser-session" aria-busy={!list.current}>
      {detail === undefined ? undefined : (
        <>
          <Heading detail={detail} title={title} />
          <Summaries detail={detail} />
          <Members members={detail.members} />
        </>
      )}
      <Messages list={list} message={message} />
    </div>
  )
}
