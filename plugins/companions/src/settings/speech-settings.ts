import { callBackend } from '../backend.ts'
import type { Rest } from '../backend.ts'

/** The voice of a profile's companion, and whether one can be picked. */
export interface VoiceSettings {
  /** The TTS provider that the profile's Hermes config names, once Hermes can tell. */
  readonly provider: string | undefined
  /** The ID of the voice that was picked there. Undefined stands for the configured voice. */
  readonly voice: string | undefined
  /** Why no voice can be picked, for the user. */
  readonly refusal: string | undefined
}

/** A voice that a provider offers. */
export interface ListedVoice {
  readonly id: string
  readonly label: string
}

/** How each profile's companion speaks, as the plugin's backend keeps it. */
export interface SpeechSettings {
  readonly readVoice: (profile: string) => Promise<VoiceSettings>
  /** Picks the voice at a provider, or returns to the configured one with an empty ID. */
  readonly chooseVoice: (profile: string, provider: string, voice: string) => Promise<void>
  /** Resolves to none when the provider cannot list its voices, whose ID is then typed. */
  readonly listVoices: (profile: string) => Promise<readonly ListedVoice[]>
  /** Resolves to whether the companion is asked for spoken-style replies. */
  readonly readSpokenStyle: (profile: string) => Promise<boolean>
  readonly setSpokenStyle: (profile: string, on: boolean) => Promise<void>
}

function malformed(): TypeError {
  return new TypeError('The backend sent malformed speech settings.')
}

function optionalText(value: unknown): string | undefined {
  if (value === null) return undefined
  if (typeof value !== 'string') throw malformed()
  return value
}

function voiceOf(data: unknown): VoiceSettings {
  if (typeof data !== 'object' || data === null) throw malformed()
  if (!('provider' in data && 'voice' in data && 'refusal' in data)) throw malformed()
  return {
    provider: optionalText(data.provider),
    voice: optionalText(data.voice),
    refusal: optionalText(data.refusal),
  }
}

function listedVoiceOf(data: unknown): ListedVoice {
  if (typeof data === 'object' && data !== null && 'id' in data && 'label' in data) {
    const { id, label } = data
    if (typeof id === 'string' && typeof label === 'string') return { id, label }
  }
  throw malformed()
}

function isOn(data: unknown): boolean {
  if (typeof data === 'object' && data !== null && 'on' in data && typeof data.on === 'boolean') {
    return data.on
  }
  throw malformed()
}

function pathOf(profile: string, setting: string): string {
  return `/speech-settings/${encodeURIComponent(profile)}/${setting}`
}

/**
 * Reaches the speech settings the plugin's backend keeps.
 * @param rest - The plugin's `ctx.rest`.
 * @returns The settings.
 */
export function createSpeechSettings(rest: Rest): SpeechSettings {
  return {
    readVoice: async (profile) => voiceOf(await callBackend(rest, pathOf(profile, 'voice'))),
    chooseVoice: async (profile, provider, voice) => {
      const body = { provider, voice }
      await callBackend(rest, pathOf(profile, 'voice'), { method: 'PUT', body })
    },
    listVoices: async (profile) => {
      const voices = await callBackend(rest, pathOf(profile, 'voices'))
      if (!Array.isArray(voices)) throw malformed()
      return voices.map((voice) => listedVoiceOf(voice))
    },
    readSpokenStyle: async (profile) =>
      isOn(await callBackend(rest, pathOf(profile, 'spoken-style'))),
    setSpokenStyle: async (profile, on) => {
      const body = { on }
      await callBackend(rest, pathOf(profile, 'spoken-style'), { method: 'PUT', body })
    },
  }
}
