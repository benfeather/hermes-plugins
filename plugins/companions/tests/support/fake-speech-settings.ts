import type { SpeechSettings, VoiceSettings } from '../../src/settings/speech-settings.ts'

const CONFIGURED: VoiceSettings = { provider: 'edge', voice: undefined, refusal: undefined }

/**
 * Keeps speech settings in memory, as the plugin's backend does, for a provider that lists two voices.
 * @param voices - Each profile's voice settings to start from.
 * @returns The settings.
 */
export function fakeSpeechSettings(
  voices: Readonly<Record<string, VoiceSettings>> = {},
): SpeechSettings {
  const kept = new Map(Object.entries(voices))
  const spoken = new Set<string>()
  const read = (profile: string): VoiceSettings => kept.get(profile) ?? CONFIGURED
  return {
    readVoice: (profile) => Promise.resolve(read(profile)),
    chooseVoice: (profile, provider, voice) => {
      kept.set(profile, { ...read(profile), provider, voice: voice === '' ? undefined : voice })
      return Promise.resolve()
    },
    listVoices: () =>
      Promise.resolve([
        { id: 'aria', label: 'Aria, English' },
        { id: 'ryan', label: 'Ryan, English' },
      ]),
    readSpokenStyle: (profile) => Promise.resolve(spoken.has(profile)),
    setSpokenStyle: (profile, on) => {
      if (on) spoken.add(profile)
      else spoken.delete(profile)
      return Promise.resolve()
    },
  }
}
