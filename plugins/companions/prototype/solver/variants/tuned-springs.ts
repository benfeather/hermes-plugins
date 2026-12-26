import type { VRM } from '@pixiv/three-vrm'

import { createSecondaryMotion } from '../../../src/stage/secondary-motion.ts'
import type { Air, Motion } from './motion.ts'

/** Variant A: the plugin's secondary-motion module from #40, imported as it is. */
export function tunedSprings(vrm: VRM, air: Air): Motion {
  const joints = [...(vrm.springBoneManager?.joints ?? [])]
  const bones = new Set(joints.map(({ bone }) => bone))
  const chains = joints.filter(({ bone }) => !(bone.parent && bones.has(bone.parent))).length
  const { update } = createSecondaryMotion(vrm, air.wind)
  return {
    counts: { chains, along: joints.length, across: 0, groups: 'every chain on its own' },
    update,
  }
}
