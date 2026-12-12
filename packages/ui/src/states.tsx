import { Skeleton } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

/**
 * A failed request's message, announced at once.
 * @param props - The message.
 * @returns The message.
 */
export function ErrorMessage({ children }: { readonly children: ReactNode }): ReactNode {
  return (
    <p role="alert" className="ui-status" data-tone="danger">
      {children}
    </p>
  )
}

/** A status line's text, and whether it warns of something to act on. */
export interface StatusMessageProps {
  readonly children: ReactNode
  /** `danger` draws it in the theme's danger colour, for a status the reader must act on. */
  readonly tone?: 'danger' | undefined
}

/**
 * A status line, such as what is loading, announced when the reader is idle.
 * @param props - The text, and its tone.
 * @returns The status line.
 */
export function StatusMessage({ children, tone }: StatusMessageProps): ReactNode {
  return (
    <p role="status" className="ui-status" data-tone={tone}>
      {children}
    </p>
  )
}

/**
 * Placeholder lines for a title and its metadata, shaped like the text they stand in for.
 * @returns The two placeholder lines.
 */
export function PlaceholderLines(): ReactNode {
  return (
    <>
      <Skeleton className="ui-skeleton-title" />
      <Skeleton className="ui-skeleton-meta" />
    </>
  )
}

/**
 * A detail pane before it has a detail to show: the failed request's message, or placeholders.
 * @param props - The message of the request that failed, or undefined while it loads.
 * @returns The message or the placeholders.
 */
export function DetailPlaceholder({ error }: { readonly error: string | undefined }): ReactNode {
  if (error !== undefined) return <ErrorMessage>{error}</ErrorMessage>
  return (
    <div aria-busy="true" className="ui-placeholder">
      <PlaceholderLines />
    </div>
  )
}
