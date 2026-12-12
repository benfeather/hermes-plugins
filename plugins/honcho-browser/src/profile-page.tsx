import { EmptyState, Skeleton } from '@hermes/plugin-sdk'
import { Markdown } from '@hermes-plugins/ui'
import { useMemo } from 'react'
import type { ReactNode } from 'react'

import type { Backend } from './backend.ts'
import type { Scope } from './location.ts'
import { useLastReady } from './last-ready.ts'
import { useResource } from './request.ts'

/** The peer whose profile to show. */
export interface ProfilePageProps {
  readonly backend: Backend
  /** The picked workspace and peer, or undefined until both are known. */
  readonly scope: Scope | undefined
}

function Card({ facts }: { readonly facts: readonly string[] }): ReactNode {
  return (
    <section aria-label="Peer card" className="honcho-browser-block">
      <h2 className="honcho-browser-heading">Peer card</h2>
      {facts.length === 0 ? (
        <EmptyState title="No peer card yet" description="Honcho has kept no facts on this peer." />
      ) : (
        <ul className="honcho-browser-facts">
          {facts.map((fact) => (
            <li key={fact} className="honcho-browser-text">
              {fact}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Representation({ text }: { readonly text: string }): ReactNode {
  return (
    <section aria-label="Representation" className="honcho-browser-block">
      <h2 className="honcho-browser-heading">Representation</h2>
      {text.trim() === '' ? (
        <EmptyState
          title="No representation yet"
          description="Honcho has drawn no conclusions about this peer."
        />
      ) : (
        <div className="honcho-browser-markdown">
          <Markdown>{text}</Markdown>
        </div>
      )}
    </section>
  )
}

/**
 * The Profile page: the selected peer's own card and its representation, full width. While another
 * peer's profile loads, the last one shown stays.
 * @param props - The scope.
 * @returns The page.
 */
export function ProfilePage({ backend, scope }: ProfilePageProps): ReactNode {
  const path = scope === undefined ? '' : `/profile?${new URLSearchParams({ ...scope })}`
  const loaded = useResource(backend.store, backend.profile, path)
  const current = useMemo(() => ({ path, response: loaded }), [path, loaded])
  const shown = useLastReady(current, loaded !== undefined)
  const { response } = shown
  let content: ReactNode
  if (response === undefined) {
    content = (
      <div aria-busy="true" className="honcho-browser-session">
        <Skeleton className="honcho-browser-skeleton-title" />
        <Skeleton className="honcho-browser-skeleton-meta" />
      </div>
    )
  } else if ('error' in response) {
    content = (
      <p role="alert" className="honcho-browser-status">
        {response.error}
      </p>
    )
  } else {
    content = (
      <div className="honcho-browser-session" aria-busy={shown.path !== path}>
        <Card facts={response.data.card} />
        <Representation text={response.data.representation} />
      </div>
    )
  }
  return <div className="honcho-browser-detail">{content}</div>
}
