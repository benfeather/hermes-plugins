import type { PluginContext } from '@hermes/plugin-sdk'

export interface Speech {
  voice: string
  rate: string
  pitch: string
  volume: string
  output_format: string
}
export interface State {
  settings: Speech
  locked: readonly string[]
}
export interface Voice {
  id: string
  language: string
  gender: string
}
export type Rest = PluginContext['rest']

function field(value: unknown, key: string): string {
  if (value !== null && typeof value === 'object') {
    const result: unknown = Reflect.get(value, key)
    if (typeof result === 'string') return result
  }
  throw new TypeError('Invalid speech field ' + key)
}

function state(value: unknown): State {
  if (
    value === null ||
    typeof value !== 'object' ||
    !('settings' in value) ||
    !('locked' in value) ||
    !Array.isArray(value.locked)
  )
    throw new TypeError('Invalid settings')
  const s = value.settings
  return {
    settings: {
      voice: field(s, 'voice'),
      rate: field(s, 'rate'),
      pitch: field(s, 'pitch'),
      volume: field(s, 'volume'),
      output_format: field(s, 'output_format'),
    },
    locked: value.locked.map(String),
  }
}

function voice(item: unknown): Voice {
  return { id: field(item, 'id'), language: field(item, 'language'), gender: field(item, 'gender') }
}

export interface Api {
  read: () => Promise<State>
  save: (settings: Speech) => Promise<State>
  voices: () => Promise<Voice[]>
  preview: (settings: Speech, text: string) => Promise<string>
}

/**
 * Scope all requests to the profile selected on this page.
 * @param rest - The plugin HTTP client.
 * @param profile - The Hermes profile name.
 * @returns The profile's speech settings client.
 */
export function api(rest: Rest, profile: string): Api {
  const query = '?profile=' + encodeURIComponent(profile)
  return {
    read: async () => state(await rest('/settings' + query)),
    save: async (body) => state(await rest('/settings' + query, { method: 'PUT', body })),
    voices: async () => {
      const data = await rest('/voices' + query)
      if (!Array.isArray(data)) throw new TypeError('Invalid catalog')
      return data.map((item: unknown) => voice(item)).toSorted((a, b) => a.id.localeCompare(b.id))
    },
    preview: async (settings, text) => {
      const data = await rest('/preview' + query, { method: 'POST', body: { settings, text } })
      const mp3 = field(data, 'mp3')
      if (!mp3) throw new TypeError('No audio')
      return 'data:audio/mpeg;base64,' + mp3
    },
  }
}
