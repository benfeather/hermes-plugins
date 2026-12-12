import { Button, EmptyState, Skeleton } from '@hermes/plugin-sdk'
import { useState } from 'react'
import type { ReactNode } from 'react'

import type { DreamConclusion, DreamDetail, RemovedConclusion } from './api.ts'
import type { Backend } from './backend.ts'
import { typeLabel } from './dream-filters.tsx'
import { dataOf, errorOf, useResource } from './request.ts'

/** Where a run's links lead. */
interface DreamLinks {
  /** Opens a conclusion on the Conclusions tab. */
  readonly openConclusion: (conclusion: string) => void
  /** Selects another run, as a removed conclusion's link to the run that removed it does. */
  readonly pick: (dream: string) => void
}

/** The run to show, and where its links lead. */
interface DreamDetailProps extends DreamLinks {
  readonly backend: Backend
  readonly workspace: string
  readonly dream: string
}

const WHEN = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const UNAVAILABLE = 'Unavailable: Honcho no longer has it.'

function Badges({ level, status }: { level: string | undefined; status: string }): ReactNode {
  return (
    <span className="honcho-browser-row-head">
      {level === undefined ? undefined : (
        <span className="honcho-browser-badge" data-level={level}>
          {level}
        </span>
      )}
      <span className="honcho-browser-badge" data-status={status}>
        {status}
      </span>
    </span>
  )
}

/**
 * A conclusion the run names: a link to it while Honcho holds it, its content and a link to the
 * run that removed it once removed, and a note once it is gone.
 * @param props - The conclusion, and where its links lead.
 * @returns The conclusion's row.
 */
function Conclusion({
  conclusion,
  links,
}: {
  readonly conclusion: DreamConclusion
  readonly links: DreamLinks
}): ReactNode {
  const { id, content, level, status, removedInRun } = conclusion
  if (status === 'current') {
    return (
      <button
        type="button"
        className="honcho-browser-row"
        onClick={() => {
          links.openConclusion(id)
        }}
      >
        <Badges level={level} status={status} />
        <span className="honcho-browser-text">{content}</span>
      </button>
    )
  }
  return (
    <div className="honcho-browser-row">
      <Badges level={level} status={status} />
      <span className="honcho-browser-text">{content ?? UNAVAILABLE}</span>
      {removedInRun === undefined ? undefined : (
        <Button
          variant="link"
          size="sm"
          className="honcho-browser-open"
          onClick={() => {
            links.pick(removedInRun)
          }}
        >
          Removed in a later run
        </Button>
      )}
    </div>
  )
}

function Created({
  created,
  links,
}: {
  readonly created: DreamDetail['created']
  readonly links: DreamLinks
}): ReactNode {
  return (
    <section aria-label="Created" className="honcho-browser-block">
      <h3 className="honcho-browser-heading">Created</h3>
      {created.length === 0 ? (
        <EmptyState title="No conclusions created" />
      ) : (
        <ul className="honcho-browser-rows">
          {created.map(({ conclusion, premises }) => (
            <li key={conclusion.id}>
              <Conclusion conclusion={conclusion} links={links} />
              {premises.length === 0 ? undefined : (
                <ul aria-label="Premises" className="honcho-browser-rows honcho-browser-premises">
                  {premises.map((premise) => (
                    <li key={premise.id}>
                      <Conclusion conclusion={premise} links={links} />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Removed({
  removed,
  links,
}: {
  readonly removed: readonly RemovedConclusion[]
  readonly links: DreamLinks
}): ReactNode {
  if (removed.length === 0) return undefined
  return (
    <section aria-label="Removed" className="honcho-browser-block">
      <h3 className="honcho-browser-heading">Removed</h3>
      <ul className="honcho-browser-rows">
        {removed.map(({ id, content, level, replacedBy }) => (
          <li key={id} className="honcho-browser-row">
            <Badges level={level} status="removed" />
            <span className="honcho-browser-text">{content}</span>
            {replacedBy === undefined ? undefined : (
              <Button
                variant="link"
                size="sm"
                className="honcho-browser-open"
                onClick={() => {
                  links.openConclusion(replacedBy)
                }}
              >
                Open its replacement
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

// The detail to show: the wanted one once it is in, and until then the last one shown
function useShown(wanted: DreamDetail | undefined): DreamDetail | undefined {
  const [shown, setShown] = useState(wanted)
  if (wanted !== undefined && wanted !== shown) setShown(wanted)
  return wanted ?? shown
}

function Header({ dream }: { readonly dream: DreamDetail['dream'] }): ReactNode {
  return (
    <header className="honcho-browser-block">
      <p className="honcho-browser-row-head">
        <span className="honcho-browser-badge">{typeLabel(dream.type ?? 'dream')}</span>
        <span className="honcho-browser-row-meta">
          {dream.observer} → {dream.observed}
        </span>
        <time className="honcho-browser-row-date" dateTime={dream.startedAt}>
          {WHEN.format(new Date(dream.startedAt))}
        </time>
      </p>
      <p className="honcho-browser-row-meta">
        {dream.status}
        {dream.trigger === undefined ? '' : ` · ${dream.trigger.replaceAll('_', ' ')}`} ·{' '}
        {dream.created} created · {dream.removed} removed
      </p>
    </header>
  )
}

/**
 * A run's detail: its type, direction, start and status, the conclusions it created with their
 * premises, and those it removed, each with its status and linked. While another run loads, the
 * last one shown stays.
 * @param props - The run, and where its links lead.
 * @returns The detail.
 */
function DreamDetailView({ backend, workspace, dream, ...links }: DreamDetailProps): ReactNode {
  const path = `/dream?${new URLSearchParams({ workspace, id: dream })}`
  const response = useResource(backend.store, backend.dream, path)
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
  return (
    <div className="honcho-browser-session" aria-busy={detail.dream.id !== dream}>
      <Header dream={detail.dream} />
      <Created created={detail.created} links={links} />
      <Removed removed={detail.removed} links={links} />
    </div>
  )
}

/** The Dreams page's detail pane: what it selects, if anything is selected. */
export interface DreamPaneProps extends DreamLinks {
  readonly backend: Backend
  /** The picked workspace's key, or undefined until it is known. */
  readonly workspace: string | undefined
  /** The selected run, or undefined when none is. */
  readonly dream: string | undefined
}

/**
 * The selected run's detail, or a prompt to pick one.
 * @param props - The selection, and where the detail's links lead.
 * @returns The pane's content.
 */
export function DreamPane({ workspace, dream, ...rest }: DreamPaneProps): ReactNode {
  if (dream === undefined || workspace === undefined) {
    return <EmptyState title="No dream run selected" description="Pick a run to see its changes." />
  }
  return <DreamDetailView workspace={workspace} dream={dream} {...rest} />
}
