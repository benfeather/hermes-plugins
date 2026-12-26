import { callBackend } from './backend.ts'
import type { Rest } from './backend.ts'

/** The session each profile's companion resumes, by its stored ID. */
export interface CurrentSessions {
  /** Resolves to undefined for a profile with no conversation to resume. */
  readonly read: (profile: string) => Promise<string | undefined>
  /** Sets the profile's current session, or none, so that its next message starts another. */
  readonly write: (profile: string, storedId: string | undefined) => Promise<void>
}

function sessionId(data: unknown): string | undefined {
  if (typeof data === 'object' && data !== null && 'session_id' in data) {
    const { session_id: id } = data
    if (typeof id === 'string') return id
    if (id === null) return undefined
  }
  throw new TypeError('The backend sent a malformed current session.')
}

function pathOf(profile: string): string {
  return `/current-sessions/${encodeURIComponent(profile)}`
}

/**
 * Reaches the current sessions the plugin's backend keeps.
 * @param rest - The plugin's `ctx.rest`.
 * @returns The current sessions.
 */
export function createCurrentSessions(rest: Rest): CurrentSessions {
  return {
    read: async (profile) => sessionId(await callBackend(rest, pathOf(profile))),
    write: async (profile, storedId) => {
      const body = { session_id: storedId ?? null }
      await callBackend(rest, pathOf(profile), { method: 'PUT', body })
    },
  }
}
