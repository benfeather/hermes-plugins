import type { CurrentSessions } from '../../src/current-sessions.ts'

/**
 * Keeps current sessions in memory, as the plugin's backend does.
 * @param ids - Each profile's current session to start from, by its stored ID.
 * @returns The current sessions.
 */
export function fakeSessions(ids: Readonly<Record<string, string>> = {}): CurrentSessions {
  const current = new Map(Object.entries(ids))
  return {
    read: (profile) => Promise.resolve(current.get(profile)),
    write: (profile, storedId) => {
      if (storedId === undefined) current.delete(profile)
      else current.set(profile, storedId)
      return Promise.resolve()
    },
  }
}
