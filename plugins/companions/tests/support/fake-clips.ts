import type { Clip, ClipStore, ClipUse } from '../../src/clip-store.ts'

const nameOf = (use: ClipUse): string => ('state' in use ? use.state : use.gesture)

const isTaken = (clips: readonly Clip[], use: ClipUse): boolean =>
  clips.some((clip) => nameOf(clip.use) === nameOf(use))

/**
 * Keeps clips in memory, as the plugin's backend does. It takes any file but an empty one, at a path
 * named after the file, and refuses a use that another of the profile's clips has.
 * @returns The store.
 */
export function fakeClips(): ClipStore {
  const kept = new Map<string, readonly Clip[]>()
  const read = (profile: string): readonly Clip[] => kept.get(profile) ?? []
  const keep = (profile: string, clips: readonly Clip[]): Promise<readonly Clip[]> => {
    kept.set(profile, clips)
    return Promise.resolve(clips)
  }
  return {
    readClips: (profile) => Promise.resolve(read(profile)),
    addClip: (profile, use, file) => {
      if (file.size === 0) return Promise.reject(new Error(`${file.name} is empty.`))
      const others = read(profile).filter(
        (clip) => 'gesture' in use || nameOf(clip.use) !== use.state,
      )
      if (isTaken(others, use)) return Promise.reject(new Error(`${nameOf(use)} is taken.`))
      return keep(profile, [...others, { id: file.name, path: `/clip-files/${file.name}`, use }])
    },
    changeClip: (profile, id, use) => {
      const clip = read(profile).find((each) => each.id === id)
      const others = read(profile).filter((each) => each !== clip)
      if (clip === undefined) return Promise.reject(new Error('That clip is gone.'))
      if (isTaken(others, use)) return Promise.reject(new Error(`${nameOf(use)} is taken.`))
      return keep(profile, [...others, { ...clip, use }])
    },
    deleteClip: (profile, id) =>
      keep(
        profile,
        read(profile).filter((clip) => clip.id !== id),
      ),
  }
}
