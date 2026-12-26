// The page's half of chat-check.sh, turn-check.sh and approval-check.sh: reads Hermes back through its own API, which the
// Webapp's session lists and chats use, and follows what the page shows.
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
  // Whether the session holds the user's text, and an answer.
  stored: async (profile: string, id: string, text: string): Promise<Json> => {
    const found = await messages(profile, id)
    return {
      asked: found.some((row) => row['role'] === 'user' && row['content'] === text),
      answered: found.some((row) => row['role'] === 'assistant'),
    }
  },
  // The length of each answer the profile's current session holds, oldest first
  answers: async (profile: string): Promise<readonly number[]> => {
    const found = await messages(profile, await current(profile))
    return found
      .filter((row) => row['role'] === 'assistant')
      .map((row) => String(row['content']).length)
  },
  // What each tool call of the profile's current session gave back, oldest first
  results: async (profile: string): Promise<readonly string[]> => {
    const found = await messages(profile, await current(profile))
    return found.filter((row) => row['role'] === 'tool').map((row) => String(row['content']))
  },
  // Whether the profile's session list, which the Webapp's sidebar shows, has the session.
  listed: async (profile: string, id: string): Promise<boolean> => {
    const body = await getJson(`/api/profiles/sessions?${query(profile)}&limit=50`)
    return listOf(body, 'sessions').some((row) => row['id'] === id && row['profile'] === profile)
  },
  // Each state the page has been in since `watch`.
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
