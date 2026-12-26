import {
  VRM,
  VRMExpression,
  VRMExpressionManager,
  VRMHumanoid,
  VRMLookAt,
  VRMLookAtBoneApplier,
  VRMLookAtRangeMap,
  VRMUtils,
} from '@pixiv/three-vrm'
import type { VRMHumanBoneName, VRMHumanBones, VRMMeta } from '@pixiv/three-vrm'
import { Group, Object3D, Vector3 } from 'three'

/** A body of bones alone, standing with its arms out and facing along the world's z. */
export interface Body {
  readonly vrm: VRM
  /** The bone that a clip turns. */
  readonly posed: (bone: VRMHumanBoneName) => Object3D
  /** Where a drawn bone is in the world. */
  readonly place: (bone: VRMHumanBoneName) => Vector3
  /** Which way a part of the body faces in the world: ahead, for a bone at rest. */
  readonly facing: (bone: VRMHumanBoneName) => Vector3
}

interface Side {
  readonly shoulder: Object3D
  readonly upperArm: Object3D
  readonly lowerArm: Object3D
  readonly hand: Object3D
  readonly upperLeg: Object3D
  readonly lowerLeg: Object3D
  readonly foot: Object3D
}

function bone(parent: Object3D, x: number, y: number): Object3D {
  const node = new Object3D()
  node.position.set(x, y, 0)
  parent.add(node)
  return node
}

// One side's limbs, where x is 1 for the way the body's left lies in its file
function limbs(chest: Object3D, hips: Object3D, x: number): Side {
  const shoulder = bone(chest, 0.03 * x, 0.12)
  const upperArm = bone(shoulder, 0.1 * x, 0)
  const lowerArm = bone(upperArm, 0.25 * x, 0)
  const upperLeg = bone(hips, 0.08 * x, -0.05)
  const lowerLeg = bone(upperLeg, 0, -0.42)
  const hand = bone(lowerArm, 0.22 * x, 0)
  return { shoulder, upperArm, lowerArm, hand, upperLeg, lowerLeg, foot: bone(lowerLeg, 0, -0.4) }
}

function skeleton(scene: Group, x: number): VRMHumanBones {
  const hips = bone(scene, 0, 0.95)
  const spine = bone(hips, 0, 0.08)
  const chest = bone(spine, 0, 0.12)
  const neck = bone(chest, 0, 0.2)
  const left = limbs(chest, hips, x)
  const right = limbs(chest, hips, -x)
  return {
    hips: { node: hips },
    spine: { node: spine },
    chest: { node: chest },
    neck: { node: neck },
    head: { node: bone(neck, 0, 0.08) },
    leftShoulder: { node: left.shoulder },
    leftUpperArm: { node: left.upperArm },
    leftLowerArm: { node: left.lowerArm },
    leftHand: { node: left.hand },
    leftUpperLeg: { node: left.upperLeg },
    leftLowerLeg: { node: left.lowerLeg },
    leftFoot: { node: left.foot },
    rightShoulder: { node: right.shoulder },
    rightUpperArm: { node: right.upperArm },
    rightLowerArm: { node: right.lowerArm },
    rightHand: { node: right.hand },
    rightUpperLeg: { node: right.upperLeg },
    rightLowerLeg: { node: right.lowerLeg },
    rightFoot: { node: right.foot },
  }
}

function found(node: Object3D | null): Object3D {
  if (!node) throw new Error('The body has no such bone.')
  return node
}

const META: Readonly<Record<'0' | '1', VRMMeta>> = {
  0: { metaVersion: '0' },
  1: { metaVersion: '1', name: 'Body', authors: ['Nobody'], licenseUrl: '' },
}

/**
 * Builds a body as a loaded model gives it.
 * @param version - Its file's version of VRM, where 0 has every bone the other way round.
 * @returns The body.
 */
export function standingBody(version: '0' | '1'): Body {
  const scene = new Group()
  const flip = version === '0' ? -1 : 1
  const bones = skeleton(scene, flip)
  scene.updateWorldMatrix(true, true)
  const humanoid = new VRMHumanoid(bones)
  scene.add(humanoid.normalizedHumanBonesRoot)
  const expressionManager = new VRMExpressionManager()
  for (const name of ['blink', 'aa', 'ih', 'ou', 'ee', 'oh']) {
    expressionManager.registerExpression(new VRMExpression(name))
  }
  const range = new VRMLookAtRangeMap(90, 10)
  const eyes = new VRMLookAtBoneApplier(humanoid, range, range, range, range)
  const lookAt = new VRMLookAt(humanoid, eyes)
  lookAt.faceFront.set(0, 0, flip)
  const vrm = new VRM({ scene, meta: META[version], humanoid, expressionManager, lookAt })
  VRMUtils.rotateVRM0(vrm)
  scene.updateWorldMatrix(true, true)
  const drawn = (name: VRMHumanBoneName): Object3D => found(humanoid.getRawBoneNode(name))
  return {
    vrm,
    posed: (name) => found(humanoid.getNormalizedBoneNode(name)),
    place: (name) => drawn(name).getWorldPosition(new Vector3()),
    facing: (name) => drawn(name).getWorldDirection(new Vector3()).multiplyScalar(flip),
  }
}
