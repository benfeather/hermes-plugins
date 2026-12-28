import { fakeClips } from './fake-clips.ts'
import type { CompanionSettings, CompanionStore } from '../../src/companion-store.ts'

const NOTHING: CompanionSettings = { avatar: undefined, backdrop: undefined }

/**
 * Keeps companion settings in memory, as the plugin's backend does. It takes any file but an empty one,
 * and says of an avatar that its model is named after the file.
 * @param settings - Each profile's settings to start from.
 * @returns The store.
 */
export function fakeCompanions(
  settings: Readonly<Record<string, CompanionSettings>> = {},
): CompanionStore {
  const kept = new Map(Object.entries(settings))
  const read = (profile: string): CompanionSettings => kept.get(profile) ?? NOTHING
  return {
    ...fakeClips(),
    read: (profile) => Promise.resolve(read(profile)),
    setFile: (profile, kind, file) => {
      if (file?.size === 0) return Promise.reject(new Error(`${file.name} is empty.`))
      const own = file && {
        path: `/files/${file.name}`,
        details: { name: file.name, authors: ['Ann'], licence: { allowRedistribution: false } },
      }
      kept.set(profile, { ...read(profile), [kind]: own })
      return Promise.resolve(read(profile))
    },
  }
}
