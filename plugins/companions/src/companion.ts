/** Every state, in the order of a turn. */
export const STATES = ['idle', 'listening', 'thinking', 'talking'] as const

/** What the stage is doing. Each state loops a clip. */
export type State = (typeof STATES)[number]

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
 * The companion with the user's own files. Each one that is undefined is the default companion's.
 * @param avatar - The avatar's path under the plugin's backend.
 * @param clips - The paths of the states' clips there.
 * @returns The companion.
 */
export function companionWith(
  avatar: string | undefined,
  clips: Readonly<Record<State, string | undefined>>,
): Companion {
  const { avatar: defaultAvatar, clips: defaults } = defaultCompanion
  return {
    avatar: avatar ?? defaultAvatar,
    clips: {
      idle: clips.idle ?? defaults.idle,
      listening: clips.listening ?? defaults.listening,
      thinking: clips.thinking ?? defaults.thinking,
      talking: clips.talking ?? defaults.talking,
    },
  }
}
