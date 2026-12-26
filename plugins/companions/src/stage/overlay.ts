import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'
import { Quaternion } from 'three'
import type { Object3D, Vector3 } from 'three'

/**
 * Movement added over the pose a clip gives a body. A clip writes only the bones it changes, so
 * what is added must come off again before the next frame, or it would build up.
 */
export interface Overlay {
  /** Turns a bone about an axis of the body: x is its left, y is up and z is ahead. */
  readonly turn: (bone: VRMHumanBoneName, axis: Vector3, radians: number) => void
  /** Turns a bone about an axis of the world. */
  readonly turnInWorld: (bone: VRMHumanBoneName, axis: Vector3, radians: number) => void
  /** Moves the hips, and all of the body with them, along the hips' own axes. */
  readonly shiftHips: (by: Vector3) => void
  /** Takes off all that was added, leaving the clip's pose. */
  readonly clear: () => void
}

/**
 * The way to the body's axes from its bones' own, which are the other way round in a VRM 0 file.
 * @param vrm - The avatar, facing along the world's z.
 * @returns The turn between them.
 */
export function bodyAxes(vrm: Pick<VRM, 'scene'>): Quaternion {
  return vrm.scene.quaternion.clone().invert()
}

/**
 * Creates an overlay on an avatar's body, with nothing added.
 * @param vrm - The avatar.
 * @returns The overlay.
 */
export function createOverlay(vrm: Pick<VRM, 'humanoid' | 'scene'>): Overlay {
  const { humanoid } = vrm
  const axes = bodyAxes(vrm)
  const hips = humanoid.getNormalizedBoneNode('hips')
  const turned = new Map<Object3D, Quaternion>()
  let hipsPlace: Vector3 | undefined

  // About an axis of the bone's parent
  const turnBone = (bone: Object3D, axis: Vector3, radians: number): void => {
    if (!turned.has(bone)) turned.set(bone, bone.quaternion.clone())
    bone.quaternion.premultiply(new Quaternion().setFromAxisAngle(axis, radians))
  }

  return {
    turn: (name, axis, radians) => {
      const bone = humanoid.getNormalizedBoneNode(name)
      if (bone) turnBone(bone, axis.clone().applyQuaternion(axes), radians)
    },
    turnInWorld: (name, axis, radians) => {
      const bone = humanoid.getNormalizedBoneNode(name)
      if (!bone?.parent) return
      const fromWorld = bone.parent.getWorldQuaternion(new Quaternion()).invert()
      turnBone(bone, axis.clone().applyQuaternion(fromWorld), radians)
    },
    shiftHips: (by) => {
      if (!hips) return
      hipsPlace ??= hips.position.clone()
      hips.position.add(by.clone().applyQuaternion(hips.quaternion))
    },
    clear: () => {
      for (const [bone, turn] of turned) bone.quaternion.copy(turn)
      turned.clear()
      if (hipsPlace) hips?.position.copy(hipsPlace)
      hipsPlace = undefined
    },
  }
}
