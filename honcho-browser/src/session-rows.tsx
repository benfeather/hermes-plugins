import { Skeleton } from '@hermes/plugin-sdk'
import { useEffect, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'

import type { SessionRow } from './api.ts'
import type { Backend } from './backend.ts'
import { dataOf } from './request.ts'

const PLACEHOLDER_ROWS = 8
// How many rows' summaries one request reads: the backend's page size, so each page is one request
const SUMMARY_BATCH = 50
const START = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

function Placeholders(): ReactNode {
  return Array.from({ length: PLACEHOLDER_ROWS }, (_, index) => (
    <li key={index} aria-hidden="true" className="honcho-browser-row">
      <Skeleton className="honcho-browser-skeleton-title" />
      <Skeleton className="honcho-browser-skeleton-meta" />
    </li>
  ))
}

function summaryPaths(workspace: string, sessions: readonly SessionRow[]): string[] {
  const paths: string[] = []
  for (let start = 0; start < sessions.length; start += SUMMARY_BATCH) {
    const batch = sessions.slice(start, start + SUMMARY_BATCH)
    const query = new URLSearchParams([
      ['workspace', workspace],
      ...batch.map(({ id }) => ['id', id]),
    ])
    paths.push(`/summaries?${query.toString()}`)
  }
  return paths
}

// Each listed session's short summary, read a batch at a time and filled in as each batch lands
function useSummaries(
  backend: Backend,
  workspace: string,
  sessions: readonly SessionRow[],
): ReadonlyMap<string, string | undefined> {
  const { store, summaries } = backend
  useSyncExternalStore(store.subscribe, store.version)
  const paths = summaryPaths(workspace, sessions)
  const generation = store.generation()
  const wanted = paths.join('\n')
  useEffect(() => {
    for (const path of wanted.split('\n')) if (path) summaries.request(path, generation)
  }, [summaries, wanted, generation])
  const found = new Map<string, string | undefined>()
  for (const path of paths) {
    for (const [id, summary] of dataOf(summaries.read(path)?.response) ?? []) found.set(id, summary)
  }
  return found
}

/** The rows of the Sessions sidebar, and what picking one does. */
export interface SessionRowsProps {
  readonly backend: Backend
  readonly workspace: string | undefined
  /** The sessions to show, or undefined while the first page loads. */
  readonly sessions: readonly SessionRow[] | undefined
  readonly selected: string | undefined
  readonly pick: (session: string) => void
}

interface RowProps {
  readonly session: SessionRow
  readonly summary: string | undefined
  readonly selected: boolean
  readonly pick: (session: string) => void
}

function Row({ session, summary, selected, pick }: RowProps): ReactNode {
  const start = START.format(new Date(session.createdAt))
  return (
    <li>
      <button
        type="button"
        className="honcho-browser-row"
        aria-current={selected || undefined}
        data-session={session.id}
        onClick={() => {
          pick(session.id)
        }}
      >
        <span className="honcho-browser-row-head">
          <span className="honcho-browser-row-title">{session.title ?? start}</span>
          {session.title === undefined ? undefined : (
            <span className="honcho-browser-row-date">{start}</span>
          )}
        </span>
        {summary === undefined ? undefined : (
          <span className="honcho-browser-row-summary">{summary}</span>
        )}
      </button>
    </li>
  )
}

/**
 * The sessions as rows: each one's Hermes title (or its start) and start, then its short summary
 * once it arrives, so the rows never wait on the summaries.
 * @param props - The sessions, the selected one, and what picking one does.
 * @returns The rows, or placeholder rows while the first page loads.
 */
export function SessionRows({
  backend,
  workspace,
  sessions,
  selected,
  pick,
}: SessionRowsProps): ReactNode {
  const listed = workspace === undefined ? [] : (sessions ?? [])
  const summaries = useSummaries(backend, workspace ?? '', listed)
  if (sessions === undefined) return <Placeholders />
  return sessions.map((session) => (
    <Row
      key={session.id}
      session={session}
      summary={summaries.get(session.id)}
      selected={session.id === selected}
      pick={pick}
    />
  ))
}
