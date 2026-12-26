import type { VRM } from '@pixiv/three-vrm'

import type { Spectrum } from '../speech/lip-sync.ts'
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
