import { useState } from 'react'

// Storage may be off (a private window, a blocked site): the flag then lasts as long as the page
function stored(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === 'true'
  } catch {
    return false
  }
}

function store(key: string, value: boolean): void {
  try {
    window.localStorage.setItem(key, String(value))
  } catch {
    // Without storage, the next mount starts from false
  }
}

/**
 * A yes-or-no UI choice kept in the browser's storage, so it outlives the component that shows it.
 * @param key - The storage key.
 * @returns The flag, and a function that sets it.
 */
export function useStoredFlag(key: string): readonly [boolean, (value: boolean) => void] {
  const [value, setValue] = useState(() => stored(key))
  const set = (next: boolean): void => {
    setValue(next)
    store(key, next)
  }
  return [value, set] as const
}
