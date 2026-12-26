// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { callBackend, loadFile } from '../src/backend.ts'
import type { Rest } from '../src/backend.ts'

const BYTES = new Uint8Array([1, 2, 3])
const fetched = vi.fn<typeof fetch>()

function request(): { readonly url: unknown; readonly token: string | null } {
  const [url, init] = fetched.mock.lastCall!
  return { url, token: new Headers(init?.headers).get('X-Hermes-Session-Token') }
}

beforeEach(() => {
  fetched.mockResolvedValue(new Response(BYTES))
  vi.stubGlobal('fetch', fetched)
  sessionStorage.setItem(
    `hermes.webapp.session.v1:${JSON.stringify([window.location.origin, '/hermes'])}`,
    'the-token',
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

it('fetches a file under the base path with the session token, naming no profile', async () => {
  vi.stubGlobal('__HERMES_BASE_PATH__', '/hermes')
  expect(new Uint8Array(await loadFile('/defaults/avatar'))).toStrictEqual(BYTES)
  expect(request()).toStrictEqual({
    url: '/hermes/api/plugins/companions/defaults/avatar',
    token: 'the-token',
  })
})

it('sends no token behind a sign-in, where the cookie authenticates', async () => {
  vi.stubGlobal('__HERMES_AUTH_REQUIRED__', true)
  await loadFile('/defaults/avatar')
  expect(request()).toStrictEqual({
    url: '/api/plugins/companions/defaults/avatar',
    token: null,
  })
})

it('says which file the backend refused', async () => {
  fetched.mockResolvedValue(new Response('', { status: 404 }))
  await expect(loadFile('/defaults/clips/dance')).rejects.toThrow(/404.*\/defaults\/clips\/dance/u)
})

it('pins a JSON call to the launch profile, whatever its query', async () => {
  const rest: Rest = (path) => Promise.resolve({ path })
  await expect(callBackend(rest, '/a')).resolves.toStrictEqual({ path: '/a?profile=' })
  await expect(callBackend(rest, '/a?b=c')).resolves.toStrictEqual({ path: '/a?b=c&profile=' })
})
