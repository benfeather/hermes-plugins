import type { ReactNode } from 'react'

/**
 * Dots in the text box while the agent thinks, and the words a screen reader announces. The status is
 * on the page before it has anything to say, so that what appears in it is announced.
 * @param props - Whether the agent is thinking.
 * @returns The status, empty while it is not.
 */
export function ThinkingIndicator({ thinking }: { readonly thinking: boolean }): ReactNode {
  return (
    <span role="status" className="companions-thinking">
      {thinking && (
        <>
          <span aria-hidden="true" className="companions-thinking-dots">
            <i />
            <i />
            <i />
          </span>
          <span className="companions-unseen">The agent is thinking</span>
        </>
      )}
    </span>
  )
}
