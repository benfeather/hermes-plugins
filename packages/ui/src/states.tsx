import { Skeleton } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

/**
 * A failed request's message, announced as it appears.
 * @param props - The message.
 * @returns The message.
 */
export function ErrorMessage({ children }: { readonly children: ReactNode }): ReactNode {
  return (
    <p role="alert" className="ui-status">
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
