import { VRMSpringBoneJoint, VRMSpringBoneManager } from '@pixiv/three-vrm'
import type { VRMSpringBoneJointSettings } from '@pixiv/three-vrm'
import { Group, Object3D, Vector3 } from 'three'

/** A head with one lock of hair hanging from it. */
export interface SpringModel {
  readonly scene: Group
  readonly head: Object3D
  readonly springBoneManager: VRMSpringBoneManager
  /** Where the end of the lock is in the world. */
  readonly tip: () => Vector3
}

const JOINTS = 4
const JOINT_LENGTH = 0.06

/** The forces VRoid Studio exports hair with. */
export const STIFF_HAIR = { stiffness: 0.6, gravityPower: 0, dragForce: 0.4 } as const

/**
 * Builds a model that is only a head and a lock of hair.
 * @param settings - The forces on each of the lock's joints.
 * @param name - What each of the lock's bones is called.
 * @returns The model.
 */
export function springModel(
  settings: Partial<VRMSpringBoneJointSettings>,
  name = 'Hair',
): SpringModel {
  const scene = new Group()
  const head = new Object3D()
  scene.add(head)
  head.position.y = 1.5
  const springBoneManager = new VRMSpringBoneManager()
  let bone = new Object3D()
  bone.name = name
  head.add(bone)
  for (let i = 0; i < JOINTS; i += 1) {
    const child = new Object3D()
    child.name = name
    child.position.y = -JOINT_LENGTH
    bone.add(child)
    springBoneManager.addJoint(new VRMSpringBoneJoint(bone, child, settings))
    bone = child
  }
  scene.updateWorldMatrix(true, true)
  springBoneManager.setInitState()
  return { scene, head, springBoneManager, tip: () => bone.getWorldPosition(new Vector3()) }
}
