import type { VRM } from '@pixiv/three-vrm'
import { MToonNodeMaterial } from '@pixiv/three-vrm/nodes'
import type { Vector3 } from 'three'

import type { Spectrum } from '../speech/lip-sync.ts'
import { breathe } from './breathing.ts'
import { createFace } from './face.ts'
import { createGaze } from './gaze.ts'
import { createOverlay } from './overlay.ts'
import { createSecondaryMotion } from './secondary-motion.ts'
import { sway } from './sway.ts'

/**
 * What a body does over any clip: by itself it breathes, sways, blinks and looks at the watcher, and
 * its mouth follows its voice.
 */
export interface Vitals {
  /**
   * Moves them on by some seconds over the pose its clip has just set, then the secondary motion that
   * follows the body. It takes the place of `VRM.update`. With no watcher, the head and eyes rest,
   * and with nothing heard of its voice, the mouth closes.
   */
  readonly update: (delta: number, watcher?: Vector3, heard?: Spectrum) => void
}

/**
 * Creates an avatar's vitals.
 * @param vrm - The avatar.
 * @param random - Gives a number from 0 up to 1, which times the blinks.
 * @returns The vitals.
 */
export function createVitals(vrm: VRM, random: () => number = Math.random): Vitals {
  const { humanoid, lookAt, materials, nodeConstraintManager } = vrm
  const overlay = createOverlay(vrm)
  const gaze = createGaze(vrm, overlay)
  const face = createFace(vrm, random)
  const secondaryMotion = createSecondaryMotion(vrm)
  let time = 0
  return {
    update: (delta, watcher, heard) => {
      time += delta
      sway(vrm, overlay, time)
      breathe(overlay, time)
      if (watcher) gaze.turnHead(delta, watcher)
      humanoid.update()
      overlay.clear()
      gaze.aimEyes()
      lookAt?.update(delta)
      face(delta, heard)
      nodeConstraintManager?.update()
      for (const material of materials ?? []) {
        if (material instanceof MToonNodeMaterial) material.update(delta)
      }
      secondaryMotion.update(delta)
    },
  }
}
