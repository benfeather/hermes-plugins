import { useEffect, useState } from 'react'

// Long enough to look for a word, and short enough that the avatar does not wait on a user who left
const PAUSE_MS = 3000

/** Whether the user is typing, which lasts a few seconds past the last change. */
export interface Typing {
  readonly typing: boolean
  /** Counts a change of the text as typing. */
  readonly onType: () => void
  /** Ends it at once, for a message that was sent. */
  readonly onSent: () => void
}

/**
 * Follows whether the user is typing.
 * @returns Whether they are, and what to tell it.
 */
export function useTyping(): Typing {
  // How many changes there were since the user started, or none while they are not typing
  const [changes, setChanges] = useState(0)
  useEffect(() => {
    if (changes === 0) return undefined
    const pause = setTimeout(() => {
      setChanges(0)
    }, PAUSE_MS)
    return () => {
      clearTimeout(pause)
    }
  }, [changes])
  return {
    typing: changes > 0,
    onType: () => {
      setChanges((before) => before + 1)
    },
    onSent: () => {
      setChanges(0)
    },
  }
}
