import { useEffect, useState } from 'react'

/** What was loaded, or why it could not be. It is empty while it loads. */
export interface Loaded<Value> {
  readonly value?: Value
  readonly error?: string
}

/**
 * Loads a value once for a profile.
 * @param load - Loads it. It must stay the same function between renders.
 * @param profile - The profile's name.
 * @returns The value, once it is there.
 */
export function useLoaded<Value>(
  load: (profile: string) => Promise<Value>,
  profile: string,
): Loaded<Value> {
  const [loaded, setLoaded] = useState<Loaded<Value>>({})
  useEffect(() => {
    let current = true
    const read = async (): Promise<void> => {
      let result: Loaded<Value>
      try {
        result = { value: await load(profile) }
      } catch (error) {
        result = { error: error instanceof Error ? error.message : String(error) }
      }
      if (current) setLoaded(result)
    }
    void read()
    return () => {
      current = false
    }
  }, [load, profile])
  return loaded
}
