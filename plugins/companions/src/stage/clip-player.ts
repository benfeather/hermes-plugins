import { AnimationMixer } from 'three'
import type { AnimationClip, Object3D } from 'three'

import type { State } from '../companion.ts'

/** Loops the clip of an avatar's current state. */
export interface ClipPlayer {
  /** Fades to a state's clip. States that share a clip change without restarting it. */
  readonly setState: (state: State) => void
  /** Moves the clips on by some seconds, and poses the avatar. */
  readonly update: (delta: number) => void
}

const FADE_SECONDS = 0.4

/**
 * Loads each state's clip, and a file that several states name only once, so they share one clip.
 * @param paths - The path of each state's clip.
 * @param load - Loads the clip at a path.
 * @returns Each state's clip.
 */
export async function loadClips(
  paths: Readonly<Record<State, string>>,
  load: (path: string) => Promise<AnimationClip>,
): Promise<Record<State, AnimationClip>> {
  const loading = new Map<string, Promise<AnimationClip>>()
  const clipAt = (path: string): Promise<AnimationClip> => {
    const clip = loading.get(path) ?? load(path)
    loading.set(path, clip)
    return clip
  }
  const [idle, listening, thinking, talking] = await Promise.all([
    clipAt(paths.idle),
    clipAt(paths.listening),
    clipAt(paths.thinking),
    clipAt(paths.talking),
  ])
  return { idle, listening, thinking, talking }
}

/**
 * Plays an avatar's clips by its state, starting in `idle`.
 * @param root - The object the clips' tracks are found under.
 * @param clips - The clip each state loops.
 * @returns The player.
 */
export function createClipPlayer(
  root: Object3D,
  clips: Readonly<Record<State, AnimationClip>>,
): ClipPlayer {
  const mixer = new AnimationMixer(root)
  let playing = mixer.clipAction(clips.idle).play()
  return {
    setState: (state) => {
      const next = mixer.clipAction(clips[state])
      if (next === playing) return
      next.reset().play().crossFadeFrom(playing, FADE_SECONDS, false)
      playing = next
    },
    update: (delta) => {
      mixer.update(delta)
    },
  }
}
