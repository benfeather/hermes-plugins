import { Codicon } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

/** What the agent is doing. One that waits for the user's answer is also thinking. */
export interface ThinkingIndicatorProps {
  readonly thinking: boolean
  readonly waiting: boolean
}

/**
 * Dots in the text box while the agent thinks, or a question mark while it waits for the user, and the
 * words a screen reader announces. The status is on the page before it has anything to say, so that
 * what appears in it is announced.
 * @param props - Whether the agent is thinking, and whether it waits for the user.
 * @returns The status, empty while it does neither.
 */
export function ThinkingIndicator({ thinking, waiting }: ThinkingIndicatorProps): ReactNode {
  return (
    <span role="status" className="companions-thinking">
      {waiting && (
        <>
          <Codicon name="question" aria-hidden="true" />
          <span className="companions-unseen">The agent is waiting for your answer</span>
        </>
      )}
      {thinking && !waiting && (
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
