import { askBackend, callBackend, uploadToBackend } from './backend.ts'
import type { Rest } from './backend.ts'
import { STATES } from './companion.ts'
import type { State } from './companion.ts'

/** What a clip is for: the state that loops it, or the gesture it is, by its name. */
export type ClipUse = { readonly state: State } | { readonly gesture: string }

/** A clip the user uploaded. */
export interface Clip {
  readonly id: string
  /** Its path under the plugin's backend. */
  readonly path: string
  readonly use: ClipUse
}

/**
 * Each profile's own clips, as the plugin's backend keeps them. Each change resolves to the clips the
 * profile then has, and rejects with a message for the user when the backend refuses it.
 */
export interface ClipStore {
  /** Reads a profile's clips. A state that none of them is for plays its default clip. */
  readonly readClips: (profile: string) => Promise<readonly Clip[]>
  /** Uploads a clip. One for a state takes the place of the clip that state had. */
  readonly addClip: (profile: string, use: ClipUse, file: File) => Promise<readonly Clip[]>
  readonly changeClip: (profile: string, id: string, use: ClipUse) => Promise<readonly Clip[]>
  readonly deleteClip: (profile: string, id: string) => Promise<readonly Clip[]>
}

function malformed(): TypeError {
  return new TypeError('The backend sent a malformed clip.')
}

function parseUse(state: unknown, gesture: unknown): ClipUse {
  if (typeof gesture === 'string') return { gesture }
  const known = STATES.find((each) => each === state)
  if (known === undefined) throw malformed()
  return { state: known }
}

function clipOf(data: unknown): Clip {
  if (typeof data !== 'object' || data === null) throw malformed()
  if (!('id' in data && 'path' in data && 'state' in data && 'gesture' in data)) throw malformed()
  const { id, path, state, gesture } = data
  if (typeof id !== 'string' || typeof path !== 'string') throw malformed()
  return { id, path, use: parseUse(state, gesture) }
}

function clipsOf(data: unknown): readonly Clip[] {
  if (!Array.isArray(data)) throw malformed()
  return data.map((clip) => clipOf(clip))
}

function pathOf(profile: string, id?: string): string {
  const path = `/clips/${encodeURIComponent(profile)}`
  return id === undefined ? path : `${path}/${encodeURIComponent(id)}`
}

/**
 * Reaches the clips the plugin's backend keeps.
 * @param rest - The plugin's `ctx.rest`.
 * @returns The store.
 */
export function createClipStore(rest: Rest): ClipStore {
  return {
    readClips: async (profile) => clipsOf(await callBackend(rest, pathOf(profile))),
    addClip: async (profile, use, file) => {
      const query = new URLSearchParams({ ...use }).toString()
      return clipsOf(await uploadToBackend(rest, `${pathOf(profile)}?${query}`, file))
    },
    changeClip: async (profile, id, use) =>
      clipsOf(await askBackend(rest, pathOf(profile, id), { method: 'PUT', body: use })),
    deleteClip: async (profile, id) =>
      clipsOf(await askBackend(rest, pathOf(profile, id), { method: 'DELETE' })),
  }
}

/**
 * Finds the clip that a state has of its own.
 * @param clips - A profile's clips.
 * @param state - The state.
 * @returns The clip's path, or undefined when the state plays its default clip.
 */
export function clipFor(clips: readonly Clip[], state: State): string | undefined {
  return clips.find(({ use }) => 'state' in use && use.state === state)?.path
}
