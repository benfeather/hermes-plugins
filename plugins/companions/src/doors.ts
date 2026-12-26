/** The page's own fetch: the only door a binary or streamed body comes back through. */

/** Where a Webapp with no sign-in keeps the tab's token. Behind a sign-in there is none: the cookie authenticates. */
function auth(): { headers: Record<string, string>; how: string } {
  const page = window as Window & {
    __HERMES_BASE_PATH__?: string
    __HERMES_AUTH_REQUIRED__?: boolean
  }
  const base = page.__HERMES_BASE_PATH__ ?? ''
  if (page.__HERMES_AUTH_REQUIRED__ === true) return { headers: {}, how: 'sign-in cookie' }
  const key = `hermes.webapp.session.v1:${JSON.stringify([location.origin, base])}`
  const token = sessionStorage.getItem(key) ?? ''
  return {
    headers: { 'X-Hermes-Session-Token': token },
    how: `sessionStorage token (${token.length} chars)`,
  }
}

export async function backend(
  path: string,
  init: RequestInit = {},
): Promise<{ response: Response; how: string }> {
  const page = window as Window & { __HERMES_BASE_PATH__?: string }
  const { headers, how } = auth()
  const response = await fetch(`${page.__HERMES_BASE_PATH__ ?? ''}/api/plugins/companions${path}`, {
    ...init,
    credentials: 'same-origin',
    headers,
  })
  if (!response.ok) throw new Error(`${response.status}: ${await response.text()}`)
  return { response, how }
}

export function bytesOf(b64: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}
