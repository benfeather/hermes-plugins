import { AnimationMixer, LoopOnce } from 'three'
import type { AnimationAction, AnimationClip, Object3D } from 'three'

import type { State } from '../companion.ts'
import { createBlend } from './blend.ts'

/** Loops the clip of an avatar's current state, and plays gestures once over it. */
export interface ClipPlayer {
  /** Fades to a state's clip. States that share a clip change without restarting it. */
  readonly setState: (state: State) => void
  /**
   * Plays a clip once over the state's, which carries on under it, and fades back to it. Another
   * gesture takes over from one still playing. What the clip does not move stays with the state's.
   */
  readonly playGesture: (clip: AnimationClip) => void
  /** Moves the clips on by some seconds, and poses the avatar. */
  readonly update: (delta: number) => void
}

const STATE_FADE_SECONDS = 0.4
const GESTURE_FADE_SECONDS = 0.3
// The state's least share under a gesture. The gesture's weight is a multiple of it, so it cannot be 0.
const LEAST_REST = 1e-4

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

interface Gesture {
  readonly action: AnimationAction
  /** Seconds left until it starts to fade out. */
  left: number
}

// Plays gestures over whatever else a mixer plays
function createGestures(mixer: AnimationMixer): {
  readonly play: ClipPlayer['playGesture']
  /** Weighs the gestures against the other clips of the mixer, whose weights add up to 1. */
  readonly advance: (delta: number) => void
} {
  // Undefined stands for the state's clip, showing with no gesture over it
  const blend = createBlend<Gesture | undefined>(undefined)
  let playing: Gesture | undefined
  return {
    play: (clip) => {
      // A mixer plays a clip once at a time, and this one may still be fading out
      const action = mixer.clipAction(clip.clone()).setLoop(LoopOnce, 1)
      action.clampWhenFinished = true
      const left = Math.max(clip.duration - GESTURE_FADE_SECONDS, GESTURE_FADE_SECONDS)
      playing = { action: action.play(), left }
      blend.lead(playing)
    },
    advance: (delta) => {
      if (playing) {
        playing.left -= delta
        if (playing.left <= 0) playing = undefined
        blend.lead(playing)
      }
      const before = [...blend.members()]
      blend.advance(delta / GESTURE_FADE_SECONDS)
      const rest = Math.max(blend.shareOf(undefined), LEAST_REST)
      for (const gesture of before) {
        const share = blend.shareOf(gesture)
        if (gesture) gesture.action.weight = share / rest
        if (gesture && gesture !== playing && share === 0)
          mixer.uncacheAction(gesture.action.getClip())
      }
    },
  }
}

/**
 * Plays an avatar's clips by its state, starting in `idle`, and gestures over them.
 * @param root - The object the clips' tracks are found under.
 * @param clips - The clip each state loops.
 * @returns The player.
 */
export function createClipPlayer(
  root: Object3D,
  clips: Readonly<Record<State, AnimationClip>>,
): ClipPlayer {
  const mixer = new AnimationMixer(root)
  const blend = createBlend(mixer.clipAction(clips.idle).play())
  const gestures = createGestures(mixer)
  return {
    setState: (state) => {
      const next = mixer.clipAction(clips[state])
      if (blend.shareOf(next) === 0) next.reset().play()
      blend.lead(next)
    },
    playGesture: gestures.play,
    update: (delta) => {
      const before = [...blend.members()]
      blend.advance(delta / STATE_FADE_SECONDS)
      for (const action of before) action.weight = blend.shareOf(action)
      gestures.advance(delta)
      mixer.update(delta)
    },
  }
}
