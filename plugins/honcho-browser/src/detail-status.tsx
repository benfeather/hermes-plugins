import { Skeleton } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

/**
 * A detail pane before it has a detail to show: the failed request's message, or placeholders.
 * @param props - The message of the request that failed, or undefined while it loads.
 * @returns The message or the placeholders.
 */
export function DetailPlaceholder({ error }: { readonly error: string | undefined }): ReactNode {
  if (error !== undefined) {
    return (
      <p role="alert" className="honcho-browser-status">
        {error}
      </p>
    )
  }
  return (
    <div aria-busy="true" className="honcho-browser-session">
      <Skeleton className="honcho-browser-skeleton-title" />
      <Skeleton className="honcho-browser-skeleton-meta" />
    </div>
  )
}
