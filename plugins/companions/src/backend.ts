// The one module that knows how to reach the plugin's backend.
//
// `ctx.rest` parses every response as JSON, so a file comes through the page's own `fetch`. That
// rests on three Webapp internals, read here alone: `__HERMES_BASE_PATH__`, `__HERMES_AUTH_REQUIRED__`
// and the session token's key in `sessionStorage`.
//
// Hermes runs a call for the profile its `?profile=` names, and buffers it in another process unless
// that is the launch profile. So no call here names one: a companion's profile needs another name.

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
