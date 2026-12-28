// The page's half of chat-check.sh, turn-check.sh, approval-check.sh, clarify-check.sh, connect-check.sh
// and connection-check.sh: reads Hermes back through its own API, which the Webapp's session lists and
// chats use, and follows what the page shows.
import type { host } from '@hermes/plugin-sdk'

declare global {
  interface Window {
    readonly __HERMES_PLUGIN_SDK__: {
      readonly host: typeof host & {
        readonly getGateway: () => { readonly invalidate: (reason: string) => void }
      }
    }
  }
}

type Json = Readonly<Record<string, unknown>>

const isJson = (value: unknown): value is Json => typeof value === 'object' && value !== null
const asJson = (value: unknown): Json => {
  if (!isJson(value)) throw new TypeError('Hermes sent no JSON object.')
  return value
}
const getJson = async (path: string): Promise<Json> => {
  const response = await fetch(path, { credentials: 'same-origin' })
  if (!response.ok) throw new Error(`Hermes answered ${response.status} for ${path}.`)
  return asJson(await response.json())
}
const listOf = (body: Json, key: string): readonly Json[] => {
  const list = body[key]
  if (!Array.isArray(list)) throw new TypeError(`Hermes sent no ${key}.`)
  return list.map((item) => asJson(item))
}
const countOf = (list: unknown): number => (Array.isArray(list) ? list.length : 0)
const isInterrupted = (metadata: unknown): boolean =>
  isJson(metadata) && metadata['interrupted'] === true
const query = (profile: string): string => `profile=${encodeURIComponent(profile)}`

const current = async (profile: string): Promise<string> => {
  const body = await getJson(`/api/plugins/companions/current-sessions/${profile}`)
  return String(body['session_id'])
}
const messages = async (profile: string, id: string): Promise<readonly Json[]> =>
  listOf(await getJson(`/api/sessions/${id}/messages?${query(profile)}`), 'messages')

const states: string[] = []

const chatCheck = {
  current,
  stored: async (profile: string, id: string, text: string): Promise<Json> => {
    const found = await messages(profile, id)
    return {
      asked: found.some((row) => row['role'] === 'user' && row['content'] === text),
      answered: found.some((row) => row['role'] === 'assistant'),
    }
  },
  // Whether Hermes runs a turn in a session, and what its last reply's row says of an interruption
  left: async (profile: string, id: string): Promise<Json> => {
    const { __HERMES_PLUGIN_SDK__: sdk } = window
    const params = { profile, session_id: id, display_projection: true }
    const resumed = asJson(await sdk.host.request('session.resume', params))
    const replies = listOf(resumed, 'display_messages').filter((row) => row['role'] === 'assistant')
    return {
      running: resumed['running'],
      waiting:
        countOf(resumed['prompts']) +
        countOf(resumed['open_requests']) +
        Number(isJson(resumed['pending_connection'])),
      interrupted: isInterrupted(replies.at(-1)?.['display_metadata']),
    }
  },
  answers: async (profile: string): Promise<readonly number[]> => {
    const found = await messages(profile, await current(profile))
    return found
      .filter((row) => row['role'] === 'assistant')
      .map((row) => String(row['content']).length)
  },
  results: async (profile: string): Promise<readonly string[]> => {
    const found = await messages(profile, await current(profile))
    return found.filter((row) => row['role'] === 'tool').map((row) => String(row['content']))
  },
  listed: async (profile: string, id: string): Promise<boolean> => {
    const body = await getJson(`/api/profiles/sessions?${query(profile)}&limit=50`)
    return listOf(body, 'sessions').some((row) => row['id'] === id && row['profile'] === profile)
  },
  // Drops the Webapp's socket to the gateway, and keeps it from opening another for a while
  drop: (forMs: number): void => {
    const { __HERMES_PLUGIN_SDK__: sdk, WebSocket: Socket } = window
    window.WebSocket = new Proxy(Socket, {
      construct: () => {
        throw new Error('The check keeps the connection down.')
      },
    })
    sdk.host.getGateway().invalidate('connection-check')
    setTimeout(() => {
      window.WebSocket = Socket
    }, forMs)
  },
  states: (): readonly string[] => states,
  watch: (): void => {
    const page = document.querySelector<HTMLElement>('.companions')
    if (!page) throw new Error('The Companions page is not open.')
    states.length = 0
    new MutationObserver(() => {
      states.push(page.dataset['state'] ?? '')
    }).observe(page, { attributeFilter: ['data-state'] })
  },
  said: (): string => document.querySelector('.companions-transcript')?.textContent ?? '',
}
Object.assign(window, { chatCheck })
