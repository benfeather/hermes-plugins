// The measurement behind arm-check.ts: how deep an avatar's arms reach into its body.
import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'
import { AnimationMixer, Vector3 } from 'three'
import type { AnimationClip, Object3D } from 'three'

import { torsoSurface } from './torso.ts'

const SLICE = 0.02
const SECTORS = 36
const FRAME = 1 / 30
const STEPS = 10

// How far inside a solid a point is, in metres. Outside it, the depth is negative.
type DepthOf = (point: Vector3) => number

const sliceOf = (y: number): number => Math.floor(y / SLICE)
const sectorOf = (x: number, z: number): number =>
  Math.floor(((Math.atan2(z, x) / (2 * Math.PI) + 1) % 1) * SECTORS)

function middleOf(values: readonly number[]): number {
  let [least, most] = [Infinity, -Infinity]
  for (const value of values) {
    least = Math.min(least, value)
    most = Math.max(most, value)
  }
  return (least + most) / 2
}

// The nearest sector that the surface reaches, counting round one way
function reachFrom(radii: readonly number[], sector: number, way: 1 | -1): number {
  for (let away = 0; away < SECTORS; away += 1) {
    const radius = radii[(sector + way * away + SECTORS) % SECTORS] ?? 0
    if (radius > 0) return radius
  }
  return 0
}

function outlineOf(points: readonly Vector3[]): DepthOf {
  const x = middleOf(points.map((point) => point.x))
  const z = middleOf(points.map((point) => point.z))
  const radii = Array.from({ length: SECTORS }, () => 0)
  for (const point of points) {
    const sector = sectorOf(point.x - x, point.z - z)
    radii[sector] = Math.max(radii[sector] ?? 0, Math.hypot(point.x - x, point.z - z))
  }
  // A hole in the mesh is closed by its wider edge, so it never reads as clear
  const closed = radii.map((_, i) => Math.max(reachFrom(radii, i, 1), reachFrom(radii, i, -1)))
  return (point) =>
    (closed[sectorOf(point.x - x, point.z - z)] ?? 0) - Math.hypot(point.x - x, point.z - z)
}

// The solid inside a surface: at each height, the outline of its farthest points. Above and below it
// is infinitely far outside.
function solidOf(points: readonly Vector3[]): DepthOf {
  const slices = Map.groupBy(points, (point) => sliceOf(point.y))
  const outlines = new Map([...slices].map(([slice, held]) => [slice, outlineOf(held)]))
  return (point) => outlines.get(sliceOf(point.y))?.(point) ?? -Infinity
}

const placeOf = (node: Object3D): Vector3 => node.getWorldPosition(new Vector3())

// The body as solids that each move with one bone: the trunk cut at its joints, and the two thighs
function bodyOf(vrm: VRM): DepthOf {
  const surface = torsoSurface(vrm)
  const nodeOf = (bone: VRMHumanBoneName): Object3D | null =>
    vrm.humanoid.getNormalizedBoneNode(bone)
  const nodesOf = (bones: readonly VRMHumanBoneName[]): Object3D[] =>
    bones.map((bone) => nodeOf(bone)).filter((node) => node !== null)
  const thighs = nodesOf(['leftUpperLeg', 'rightUpperLeg'])
  const crotch = Math.min(...thighs.map((thigh) => placeOf(thigh).y))
  const trunk = nodesOf(['hips', 'spine', 'chest', 'upperChest'])
  const solid = (node: Object3D, holds: (vertex: Vector3) => boolean): DepthOf => {
    const depthOf = solidOf(
      surface.filter((vertex) => holds(vertex)).map((vertex) => node.worldToLocal(vertex.clone())),
    )
    return (point) => depthOf(node.worldToLocal(point.clone()))
  }
  const solids = [
    ...trunk.map((node, i) => {
      const bottom = i === 0 ? crotch : placeOf(node).y
      const next = trunk[i + 1]
      const top = next ? placeOf(next).y : Infinity
      // Neighbours overlap by a slice, so a bend opens no gap between them
      return solid(node, ({ y }) => y >= bottom - SLICE && y < top + SLICE)
    }),
    ...thighs.map((node) => {
      const side = Math.sign(placeOf(node).x)
      return solid(node, ({ x, y }) => y < crotch && x * side >= 0)
    }),
  ]
  return (point) => Math.max(...solids.map((depthOf) => depthOf(point)))
}

// Points along both arms' bones. The upper half of the upper arm is left out: it joins the torso.
function armPoints(vrm: VRM): Vector3[] {
  return (['left', 'right'] as const).flatMap((side) => {
    const joints = (['UpperArm', 'LowerArm', 'Hand', 'MiddleDistal'] as const)
      .map((joint) => vrm.humanoid.getNormalizedBoneNode(`${side}${joint}`))
      .filter((node) => node !== null)
      .map((node) => placeOf(node))
    return joints.slice(1).flatMap((end, bone) => {
      const start = joints[bone] ?? end
      const from = bone === 0 ? 0.5 : 0
      return Array.from({ length: STEPS + 1 }, (_, step) =>
        start.clone().lerp(end, from + ((1 - from) * step) / STEPS),
      )
    })
  })
}

/**
 * Measures an avatar's body, to find how deep its arms reach into it.
 * @param vrm - The avatar, as loaded: in its rest pose, at the origin.
 * @returns A function that plays a clip through and gives the deepest point any arm or hand bone
 * reaches inside the torso, hips and thighs, in metres. It is negative when they stay outside.
 */
export function armDepthMeter(vrm: VRM): (clip: AnimationClip) => number {
  vrm.scene.updateWorldMatrix(true, true)
  const depthOf = bodyOf(vrm)
  return (clip) => {
    vrm.humanoid.resetNormalizedPose()
    const mixer = new AnimationMixer(vrm.scene)
    mixer.clipAction(clip).play()
    let deepest = -Infinity
    for (let time = 0; time < clip.duration; time += FRAME) {
      mixer.setTime(time)
      vrm.scene.updateWorldMatrix(true, true)
      deepest = Math.max(deepest, ...armPoints(vrm).map((point) => depthOf(point)))
    }
    mixer.stopAllAction()
    return deepest
  }
}
