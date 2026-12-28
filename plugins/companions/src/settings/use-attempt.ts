import { useState } from 'react'

/** Runs what a control does, and keeps how the last run went. */
export interface Attempt {
  readonly isRunning: boolean
  /** Why the last run failed. */
  readonly error: string | undefined
  readonly run: (action: () => Promise<void>) => Promise<void>
}

/**
 * Follows the runs of a control's action, whose failure is shown rather than thrown.
 * @returns The runner, before its first run.
 */
export function useAttempt(): Attempt {
  const [isRunning, setIsRunning] = useState(false)
  const [error, setError] = useState<string>()
  return {
    isRunning,
    error,
    run: async (action) => {
      setIsRunning(true)
      setError(undefined)
      try {
        await action()
      } catch (error_) {
        setError(error_ instanceof Error ? error_.message : String(error_))
      }
      setIsRunning(false)
    },
  }
}
