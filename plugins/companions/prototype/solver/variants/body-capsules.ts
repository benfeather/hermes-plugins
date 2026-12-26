// Capsules fitted to the body's own skin, for cloth to rest on.
import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'
import { VRMSpringBoneColliderShapeCapsule, VRMSpringBoneColliderShapeSphere } from '@pixiv/three-vrm'
import { Object3D, Quaternion, SkinnedMesh, Vector3 } from 'three'

/** A capsule along its object's y axis, from its origin. A sphere has no length. */
export interface Capsule {
  readonly part: string
  readonly object: Object3D
  readonly start: Vector3
  readonly end: Vector3
  readonly radius: number
  readonly endRadius: number
}

const UP = new Vector3(0, 1, 0)
// The share of a vertex's weight a bone must carry for the vertex to count as its skin
const OWN = 0.6
// The model's own ball for its long back hair holds the hips and legs inside it
const LARGEST = 0.2

const share = (values: number[], at: number): number =>
  values.toSorted((a, b) => a - b)[Math.floor((values.length - 1) * at)] ?? 0

function skinByBone(vrm: VRM): Map<Object3D, Vector3[]> {
  const skin = new Map<Object3D, Vector3[]>()
  vrm.scene.traverse((mesh) => {
    if (!(mesh instanceof SkinnedMesh) || /hair/iu.test(mesh.name)) return
    const { skinIndex, skinWeight, position } = mesh.geometry.attributes
    for (let vertex = 0; vertex < position.count; vertex += 1) {
      for (let slot = 0; slot < 4; slot += 1) {
        if (skinWeight.getComponent(vertex, slot) < OWN) continue
        const bone = mesh.skeleton.bones[skinIndex.getComponent(vertex, slot)]
        if (!bone) continue
        const places = skin.get(bone) ?? []
        places.push(mesh.localToWorld(mesh.getVertexPosition(vertex, new Vector3())))
        skin.set(bone, places)
      }
    }
  })
  return skin
}

function place(part: string, bone: Object3D, start: Vector3, end: Vector3, radii: [number, number]): Capsule {
  const object = new Object3D()
  object.name = `capsule ${part}`
  const along = end.clone().sub(start)
  const world = new Quaternion().setFromUnitVectors(UP, along.lengthSq() > 0 ? along.normalize() : UP)
  object.quaternion.copy(bone.getWorldQuaternion(new Quaternion()).invert().multiply(world))
  object.position.copy(bone.worldToLocal(start.clone()))
  bone.add(object)
  object.updateWorldMatrix(false, false)
  return { part, object, start, end, radius: radii[0], endRadius: radii[1] }
}

/**
 * Fits capsules to an avatar's body, standing at rest. Limbs get one along the bone, and the trunk one
 * across the body, which is wider than it is deep. The head and neck keep the model's own balls, as
 * hair covers the skin there. Hands and forearms have none: a skirt that meets them rides up the arm.
 */
export function fitCapsules(vrm: VRM): Capsule[] {
  vrm.scene.updateWorldMatrix(true, true)
  const skin = skinByBone(vrm)
  const node = (name: VRMHumanBoneName): Object3D | null => vrm.humanoid.getRawBoneNode(name)
  const capsules: Capsule[] = []

  const limb = (from: VRMHumanBoneName, to: VRMHumanBoneName): void => {
    const bone = node(from)
    const next = node(to)
    if (!bone || !next) return
    const start = bone.getWorldPosition(new Vector3())
    const end = next.getWorldPosition(new Vector3())
    const along = end.clone().sub(start)
    const length = along.length()
    along.normalize()
    const near: number[] = []
    const far: number[] = []
    for (const point of skin.get(bone) ?? []) {
      const offset = point.clone().sub(start)
      const at = offset.dot(along)
      const radius = offset.addScaledVector(along, -at).length()
      if (at > length * 0.1 && at < length * 0.45) near.push(radius)
      if (at > length * 0.55 && at < length * 0.95) far.push(radius)
    }
    if (near.length > 8 && far.length > 8)
      capsules.push(place(from, bone, start, end, [share(near, 0.6), share(far, 0.6)]))
  }

  const trunk = (name: VRMHumanBoneName): void => {
    const bone = node(name)
    const points = bone ? (skin.get(bone) ?? []) : []
    if (!bone || points.length < 30) return
    const [left, right, back, front, low, high] = [
      share(points.map(({ x }) => x), 0.03),
      share(points.map(({ x }) => x), 0.97),
      share(points.map(({ z }) => z), 0.05),
      share(points.map(({ z }) => z), 0.95),
      share(points.map(({ y }) => y), 0.05),
      share(points.map(({ y }) => y), 0.95),
    ]
    const radius = Math.min((front - back) / 2, (right - left) / 2)
    const reach = (right - left) / 2 - radius
    const centre = new Vector3((left + right) / 2, (low + high) / 2, (front + back) / 2)
    const side = new Vector3(reach, 0, 0)
    capsules.push(place(name, bone, centre.clone().sub(side), centre.clone().add(side), [radius, radius]))
  }

  for (const name of ['hips', 'spine', 'chest', 'upperChest'] as const) trunk(name)
  for (const side of ['left', 'right'] as const) {
    limb(`${side}UpperLeg`, `${side}LowerLeg`)
    limb(`${side}LowerLeg`, `${side}Foot`)
    limb(`${side}UpperArm`, `${side}LowerArm`)
  }
  for (const part of ['head', 'neck'] as const) {
    const bone = node(part)
    for (const { shape, parent, matrixWorld } of vrm.springBoneManager?.colliders ?? []) {
      if (!bone || parent !== bone) continue
      if (shape instanceof VRMSpringBoneColliderShapeSphere && shape.radius < LARGEST) {
        const centre = shape.offset.clone().applyMatrix4(matrixWorld)
        capsules.push(place(part, bone, centre, centre.clone(), [shape.radius, shape.radius]))
      }
      if (shape instanceof VRMSpringBoneColliderShapeCapsule && shape.radius < LARGEST) {
        const [start, end] = [shape.offset, shape.tail].map((at) => at.clone().applyMatrix4(matrixWorld))
        if (start && end) capsules.push(place(part, bone, start, end, [shape.radius, shape.radius]))
      }
    }
  }
  return capsules
}
