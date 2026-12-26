import type { VRM, VRMSpringBoneJoint } from '@pixiv/three-vrm'
import { Vector3 } from 'three'
import type { Object3D, Quaternion } from 'three'

import { soften, SPRING_STEP } from './spring-tuning.ts'
import { breeze } from './wind.ts'
import type { Wind } from './wind.ts'

/** The simulated movement of an avatar's hair, cloth and accessories. */
export interface SecondaryMotion {
  /**
   * Moves the simulation on by some seconds, after the body is posed. It runs in steps of its own,
   * so the frame rate does not change it, and starts at rest on the first pose it is given.
   */
  readonly update: (delta: number) => void
}

/** A joint the wind blows on, and what pulls it when the air is still. */
interface Blown {
  readonly joint: VRMSpringBoneJoint
  readonly gravity: Vector3
  readonly pull: number
}

/** A joint's bone, and its turn after each of the last two steps. */
interface Shown {
  readonly bone: Object3D
  readonly before: Quaternion
  readonly after: Quaternion
}

// The most a slow frame moves the simulation on by, in seconds
const LONGEST_CATCH_UP = 0.1

// Bones of the body itself, which some models give springs: neither the wind nor the tuning suits them
const FLESH = /breast|bust|oppai|mune|胸|乳/iu

function tune(joint: VRMSpringBoneJoint): void {
  const root = joint.bone.getWorldPosition(new Vector3())
  const tip = joint.bone.localToWorld(joint.initialLocalChildPosition.clone())
  Object.assign(joint.settings, soften(joint.settings, root.distanceTo(tip)))
}

function exposed(joint: VRMSpringBoneJoint): Blown {
  const { gravityDir, gravityPower, stiffness } = joint.settings
  return {
    joint,
    gravity: gravityDir.clone().multiplyScalar(gravityPower),
    pull: stiffness + gravityPower,
  }
}

// The solver has no outside force, but adds its gravity as given, whatever its direction and length
function blow({ joint, gravity, pull }: Blown, time: number, wind: Wind): void {
  const place = joint.bone.getWorldPosition(new Vector3())
  joint.settings.gravityDir.copy(gravity).addScaledVector(wind(time, place), pull)
  joint.settings.gravityPower = 1
}

/**
 * Simulates an avatar's hair, cloth and accessories, softening any that its model ships stiff.
 * @param vrm - The avatar, at rest. Nothing else may move its springs.
 * @param wind - The wind that blows on it.
 * @returns The simulation.
 */
export function createSecondaryMotion(
  vrm: Pick<VRM, 'scene' | 'springBoneManager'>,
  wind: Wind = breeze,
): SecondaryMotion {
  const { scene, springBoneManager: springs } = vrm
  if (!springs) return { update: () => {} }
  scene.updateWorldMatrix(true, true)
  const loose = [...springs.joints].filter(({ bone }) => !FLESH.test(bone.name))
  for (const joint of loose) tune(joint)
  const blown = loose.map((joint) => exposed(joint))
  let shown: readonly Shown[] | undefined
  let time = 0
  let owed = 0

  const seat = (): readonly Shown[] => {
    scene.updateWorldMatrix(true, true)
    springs.reset()
    return [...springs.joints].map(({ bone }) => ({
      bone,
      before: bone.quaternion.clone(),
      after: bone.quaternion.clone(),
    }))
  }

  const step = (bones: readonly Shown[]): void => {
    for (const { bone, after } of bones) {
      bone.quaternion.copy(after)
      bone.updateMatrix()
    }
    // The solver measures each joint against its child, whose place is a frame old until now
    scene.updateWorldMatrix(true, true)
    for (const each of blown) blow(each, time, wind)
    springs.update(SPRING_STEP)
    time += SPRING_STEP
    for (const { bone, before, after } of bones) {
      before.copy(after)
      after.copy(bone.quaternion)
    }
  }

  return {
    update: (delta) => {
      shown ??= seat()
      owed += Math.min(delta, LONGEST_CATCH_UP)
      for (; owed >= SPRING_STEP; owed -= SPRING_STEP) step(shown)
      // Drawn part way between two steps, or hair would judder on a screen faster than the steps
      for (const { bone, before, after } of shown) {
        bone.quaternion.slerpQuaternions(before, after, owed / SPRING_STEP)
        bone.updateMatrix()
      }
    },
  }
}
