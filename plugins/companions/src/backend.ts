// The one module that knows how to reach the plugin's backend.
//
// JSON goes through `ctx.rest`, which parses every response, so a file comes through the page's own
// `fetch`. That
// rests on three Webapp internals, read here alone: `__HERMES_BASE_PATH__`, `__HERMES_AUTH_REQUIRED__`
// and the session token's key in `sessionStorage`.
//
// Hermes runs a call for the profile its `?profile=` names, and buffers it in another process unless
// that is the launch profile. `ctx.rest` names the focused agent's when a path names none, so a JSON
// call pins the launch profile with an empty one. A companion's profile needs another name, in a
// route's path too.
import type { PluginContext } from '@hermes/plugin-sdk'

function webappGlobal(name: string): unknown {
  return Reflect.get(window, name)
}

function authHeaders(basePath: string): Record<string, string> {
  // Behind a sign-in, the same-origin cookie authenticates and there is no token
  if (webappGlobal('__HERMES_AUTH_REQUIRED__') === true) return {}
  const key = `hermes.webapp.session.v1:${JSON.stringify([window.location.origin, basePath])}`
  return { 'X-Hermes-Session-Token': window.sessionStorage.getItem(key) ?? '' }
}

/** Fetches a file by its path under the plugin's backend. */
export type LoadFile = (path: string) => Promise<ArrayBuffer>

/**
 * Fetches a file from the plugin's backend, as the launch profile.
 * @param path - The file's path under the backend, as `/defaults/avatar`.
 * @returns The file's bytes.
 * @throws {Error} When the backend refuses the request or has no such file.
 */
export async function loadFile(path: string): Promise<ArrayBuffer> {
  const configured = webappGlobal('__HERMES_BASE_PATH__')
  const basePath = typeof configured === 'string' ? configured : ''
  const response = await fetch(`${basePath}/api/plugins/companions${path}`, {
    credentials: 'same-origin',
    headers: authHeaders(basePath),
  })
  if (!response.ok) throw new Error(`The backend answered ${response.status} for ${path}.`)
  return response.arrayBuffer()
}

/** The Webapp's door to a plugin's backend, as it hands it to the plugin. */
export type Rest = PluginContext['rest']

/**
 * Calls a JSON route of the plugin's backend, as the launch profile.
 * @param rest - The plugin's `ctx.rest`.
 * @param path - The route's path under the backend, with its query, if any.
 * @param options - The method and the body, for a call that is not a plain GET.
 * @returns The response's parsed JSON.
 */
export function callBackend(
  rest: Rest,
  path: string,
  options?: Parameters<Rest>[1],
): Promise<unknown> {
  return rest(`${path}${path.includes('?') ? '&' : '?'}profile=`, options)
}

// The time a large file may take over a slow connection
const UPLOAD_TIMEOUT_MS = 10 * 60 * 1000

// The Webapp's error for a refused call holds the response's body, in which FastAPI says why
function refusalOf(error: unknown): string | undefined {
  if (!(error instanceof Error && 'body' in error && typeof error.body === 'string'))
    return undefined
  try {
    const body: unknown = JSON.parse(error.body)
    if (typeof body !== 'object' || body === null || !('detail' in body)) return undefined
    return typeof body.detail === 'string' ? body.detail : undefined
  } catch {
    return undefined
  }
}

/**
 * Uploads a file to a route of the plugin's backend, as the launch profile.
 * @param rest - The plugin's `ctx.rest`.
 * @param path - The route's path under the backend.
 * @param file - The file.
 * @returns The response's parsed JSON.
 * @throws {Error} With the backend's own message when it refuses the file.
 */
export async function uploadToBackend(rest: Rest, path: string, file: File): Promise<unknown> {
  const upload = { filename: file.name, bytes: await file.arrayBuffer() }
  try {
    return await callBackend(rest, path, { method: 'POST', upload, timeoutMs: UPLOAD_TIMEOUT_MS })
  } catch (error) {
    const refusal = refusalOf(error)
    throw refusal === undefined ? error : new Error(refusal, { cause: error })
  }
}

/**
 * Calls a JSON route of the plugin's backend that may refuse, as the launch profile.
 * @param rest - The plugin's `ctx.rest`.
 * @param path - The route's path under the backend.
 * @param options - The method and the body.
 * @returns The response's parsed JSON.
 * @throws {Error} With the backend's own message when it refuses.
 */
export async function askBackend(
  rest: Rest,
  path: string,
  options: Parameters<Rest>[1],
): Promise<unknown> {
  try {
    return await callBackend(rest, path, options)
  } catch (error) {
    const refusal = refusalOf(error)
    throw refusal === undefined ? error : new Error(refusal, { cause: error })
  }
}
