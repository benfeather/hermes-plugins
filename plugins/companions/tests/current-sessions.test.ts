import { expect, it } from 'vitest'

import type { Rest } from '../src/backend.ts'
import { createCurrentSessions } from '../src/current-sessions.ts'

// The backend's route, over the paths it was asked for
function backend(): { readonly rest: Rest; readonly held: Map<string, unknown> } {
  const held = new Map<string, unknown>()
  return {
    held,
    rest: (path, options) => {
      if (options?.method === 'PUT') held.set(path, options.body)
      return Promise.resolve(held.get(path) ?? { session_id: null })
    },
  }
}

it('keeps a session for each profile, until it is cleared', async () => {
  const sessions = createCurrentSessions(backend().rest)
  await expect(sessions.read('coder')).resolves.toBeUndefined()
  await sessions.write('coder', 'stored-1')
  await expect(sessions.read('coder')).resolves.toBe('stored-1')
  await expect(sessions.read('default')).resolves.toBeUndefined()
  await sessions.write('coder', undefined)
  await expect(sessions.read('coder')).resolves.toBeUndefined()
})

it('refuses an answer that is no current session', async () => {
  const sessions = createCurrentSessions(() => Promise.resolve({ detail: 'Not Found' }))
  await expect(sessions.read('coder')).rejects.toThrow(/malformed/u)
})
