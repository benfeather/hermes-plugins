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
