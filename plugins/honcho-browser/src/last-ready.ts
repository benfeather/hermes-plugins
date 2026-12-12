import { useState } from 'react'

/**
 * Keeps a view on its last ready value while the next one loads, so nothing flashes blank.
 * @param value - The value to show once it is ready.
 * @param ready - Whether `value` is ready to show.
 * @returns `value` while it is ready; otherwise the last ready value, or the first value given.
 */
export function useLastReady<T>(value: T, ready: boolean): T {
  const [kept, setKept] = useState(value)
  if (ready && kept !== value) setKept(value)
  return ready ? value : kept
}
