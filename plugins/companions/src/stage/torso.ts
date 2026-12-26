import type { VRM } from '@pixiv/three-vrm'
import { SkinnedMesh, Vector3 } from 'three'
import type { Object3D } from 'three'

const TORSO_BONES = [
  'hips',
  'spine',
  'chest',
  'upperChest',
  'leftUpperLeg',
  'rightUpperLeg',
] as const

// The share of a vertex's weight the torso must carry. Around the armpit, the skin and the sleeve
// that the arm moves too make way for it, so they are no part of what it must clear.
const OWN_WEIGHT = 0.8
// How far apart the points over a triangle are, in metres
const GRAIN = 0.01

function weightOn(joints: ReadonlySet<Object3D>, mesh: SkinnedMesh, vertex: number): number {
  const indices = mesh.geometry.getAttribute('skinIndex')
  const weights = mesh.geometry.getAttribute('skinWeight')
  let total = 0
  for (let slot = 0; slot < weights.itemSize; slot += 1) {
    const joint = mesh.skeleton.bones[indices.getComponent(vertex, slot)]
    if (joint && joints.has(joint)) total += weights.getComponent(vertex, slot)
  }
  return total
}

function pointsOver([a, b, c]: readonly [Vector3, Vector3, Vector3]): Vector3[] {
  const longest = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a))
  const steps = Math.max(1, Math.ceil(longest / GRAIN))
  return Array.from({ length: steps + 1 }, (_, along) =>
    Array.from({ length: steps - along + 1 }, (_unused, across) =>
      a
        .clone()
        .multiplyScalar((steps - along - across) / steps)
        .addScaledVector(b, along / steps)
        .addScaledVector(c, across / steps),
    ),
  ).flat()
}

// Points over a mesh's triangles that lie wholly on some joints
function pointsOn(joints: ReadonlySet<Object3D>, mesh: SkinnedMesh): Vector3[] {
  const { index } = mesh.geometry
  const own = new Map<number, Vector3 | undefined>()
  const cornerAt = (at: number): Vector3 | undefined => {
    const vertex = index ? index.getX(at) : at
    if (!own.has(vertex)) {
      const place = mesh.getVertexPosition(vertex, new Vector3())
      own.set(
        vertex,
        weightOn(joints, mesh, vertex) >= OWN_WEIGHT ? mesh.localToWorld(place) : undefined,
      )
    }
    return own.get(vertex)
  }
  const points: Vector3[] = []
  const { count } = index ?? mesh.geometry.getAttribute('position')
  for (let at = 0; at < count; at += 3) {
    const [a, b, c] = [cornerAt(at), cornerAt(at + 1), cornerAt(at + 2)]
    if (a && b && c) points.push(...pointsOver([a, b, c]))
  }
  return points
}

/**
 * Finds the surface of an avatar's torso, hips and thighs, with the clothes that move with them.
 * Hair, loose skirts and other parts with joints of their own are left out.
 * @param vrm - The avatar, in its rest pose, with its world matrices up to date.
 * @returns Points all over the surface, in world space, with no gap between them wider than a centimetre.
 */
export function torsoSurface(vrm: VRM): Vector3[] {
  const joints = new Set(
    TORSO_BONES.map((bone) => vrm.humanoid.getRawBoneNode(bone)).filter((node) => node !== null),
  )
  const surface: Vector3[][] = []
  vrm.scene.traverse((object) => {
    // oxlint-disable-next-line typescript/no-unsafe-argument -- `instanceof` leaves the mesh's type parameters as `any`
    if (object instanceof SkinnedMesh) surface.push(pointsOn(joints, object))
  })
  return surface.flat()
}
