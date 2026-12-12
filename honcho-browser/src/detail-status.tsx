import { Skeleton } from '@hermes/plugin-sdk'
import { useState } from 'react'
import type { ReactNode } from 'react'

/**
 * The detail to show: the wanted one once it is in, and until then the last one shown, so a pane
 * keeps its content while the next selection loads.
 * @param wanted - The selected detail, or undefined while it loads.
 * @returns The detail to show, or undefined before any has loaded.
 */
export function useShown<T>(wanted: T | undefined): T | undefined {
  const [shown, setShown] = useState(wanted)
  if (wanted !== undefined && wanted !== shown) setShown(wanted)
  return wanted ?? shown
}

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
