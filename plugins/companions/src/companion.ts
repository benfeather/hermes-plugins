/** What the stage is doing. Each state loops a clip. */
export type State = 'idle' | 'listening' | 'thinking' | 'talking'

/** A profile's avatar configuration, its files named by their paths under the plugin's backend. */
export interface Companion {
  readonly avatar: string
  /** The clip each state loops. */
  readonly clips: Readonly<Record<State, string>>
}

/** The companion of every profile that has no configuration of its own: the bundled assets. */
export const defaultCompanion: Companion = {
  avatar: '/defaults/avatar',
  clips: {
    idle: '/defaults/clips/idle',
    listening: '/defaults/clips/idle',
    thinking: '/defaults/clips/folded-arms',
    talking: '/defaults/clips/talking',
  },
}

/**
 * The companion with the user's own avatar, moving as the default one does.
 * @param avatar - The avatar's path under the plugin's backend, or undefined for the default avatar.
 * @returns The companion.
 */
export function companionWith(avatar: string | undefined): Companion {
  return avatar === undefined ? defaultCompanion : { ...defaultCompanion, avatar }
}
