import type { VRM } from '@pixiv/three-vrm'

import type { Spectrum } from '../speech/lip-sync.ts'
import { EMOTIONS } from '../speech/markers.ts'
import type { Emotion } from '../speech/markers.ts'
import { createBlink } from './blink.ts'
import { createMouth } from './mouth.ts'

/** Moves a face on by some seconds: it blinks by itself, and its mouth follows what is heard. */
export type Face = (delta: number, heard: Spectrum | undefined) => void

/**
 * Creates an avatar's face. The eyelids and the mouth are set each time it moves, whatever a clip has
 * set them to, and neither touches the other.
 * @param vrm - The avatar.
 * @param random - Gives a number from 0 up to 1, which times the blinks.
 * @returns The face, eyes open and mouth closed.
 */
export function createFace(vrm: Pick<VRM, 'expressionManager'>, random: () => number): Face {
  const blink = createBlink(random)
  const mouth = createMouth(vrm)
  return (delta, heard) => {
    vrm.expressionManager?.setValue('blink', blink(delta))
    mouth(delta, heard)
    vrm.expressionManager?.update()
  }
}

/** What an avatar's face follows of its voice. */
export interface Speaking {
  /** What is heard at this moment, for the mouth. It closes for undefined. */
  readonly heard?: Spectrum | undefined
  /** The emotion it is said with. The face is neutral for undefined. */
  readonly emotion?: Emotion | undefined
}

/** Moves a face on by some seconds towards an emotion, or back to neutral with none. */
export type Emotions = (delta: number, emotion: Emotion | undefined) => void

// Seconds in which most of an emotion comes and goes. A face takes longer to fall than to light up
const RISE = 0.12
const FALL = 0.3
// Short of the whole expression, which leaves the mouth's own shapes room to be read over it
const STRENGTH = 0.7

/**
 * Creates the emotions of an avatar's face, which is neutral. They set the expressions that the face
 * shows when it next moves. An emotion its model has no expression for leaves it neutral.
 * @param vrm - The avatar.
 * @returns The emotions.
 */
export function createEmotions({ expressionManager }: Pick<VRM, 'expressionManager'>): Emotions {
  const weights = new Map(EMOTIONS.map((name) => [name, 0]))
  for (const name of EMOTIONS) {
    const expression = expressionManager?.getExpression(name)
    if (!expression) continue
    // A model can have an expression still the mouth and the eyelids, which speak and blink here
    expression.overrideMouth = 'none'
    expression.overrideBlink = 'none'
  }
  return (delta, emotion) => {
    for (const [name, weight] of weights) {
      const [target, seconds] = name === emotion ? [STRENGTH, RISE] : [0, FALL]
      const next = weight + (target - weight) * (1 - Math.exp(-delta / seconds))
      weights.set(name, next)
      expressionManager?.setValue(name, next)
    }
  }
}
