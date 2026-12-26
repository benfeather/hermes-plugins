import type { VRM } from '@pixiv/three-vrm'

import { createLipSync, VOWELS } from '../speech/lip-sync.ts'
import type { Spectrum } from '../speech/lip-sync.ts'

/** Moves a mouth on by some seconds with what is heard, or closes it when nothing is. */
export type Mouth = (delta: number, heard: Spectrum | undefined) => void

/**
 * Creates an avatar's mouth, closed.
 * @param vrm - The avatar.
 * @returns The mouth.
 */
export function createMouth({ expressionManager }: Pick<VRM, 'expressionManager'>): Mouth {
  const lipSync = createLipSync()
  return (delta, heard) => {
    const shape = lipSync(delta, heard)
    for (const vowel of VOWELS) expressionManager?.setValue(vowel, shape[vowel])
  }
}
