import { EmptyState, Skeleton, Streamdown } from '@hermes/plugin-sdk'
import { useMemo } from 'react'
import type { ReactNode } from 'react'

import type { Backend } from './backend.ts'
import { useLastReady } from './last-ready.ts'
import { useResource } from './request.ts'

/** The peer whose profile to show. */
export interface ProfilePageProps {
  readonly backend: Backend
  /** The picked workspace's key, or undefined until it is known. */
  readonly workspace: string | undefined
  /** The picked peer, or undefined until it is known. */
  readonly peer: string | undefined
}

const noRehypePlugins: readonly unknown[] = []
const safeLink = /^(?:https?:\/\/|mailto:)/iu

function Link({ href = '', children }: { href?: string; children?: ReactNode }): ReactNode {
  if (!safeLink.test(href)) return <span>{children}</span>
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

function ImageAlt({ alt }: { alt?: string }): ReactNode {
  return <span>{alt}</span>
}

const components = { a: Link, img: ImageAlt }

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
          <Streamdown
            mode="static"
            controls={false}
            parseIncompleteMarkdown={false}
            skipHtml
            rehypePlugins={noRehypePlugins}
            components={components}
          >
            {text}
          </Streamdown>
        </div>
      )}
    </section>
  )
}

/**
 * The Profile page: the selected peer's own card and its representation, full width. While another
 * peer's profile loads, the last one shown stays.
 * @param props - The workspace and peer.
 * @returns The page.
 */
export function ProfilePage({ backend, workspace, peer }: ProfilePageProps): ReactNode {
  const path =
    workspace === undefined || peer === undefined
      ? ''
      : `/profile?${new URLSearchParams({ workspace, peer })}`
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
