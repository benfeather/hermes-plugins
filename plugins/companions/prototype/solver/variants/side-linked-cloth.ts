import type { VRM } from '@pixiv/three-vrm'
import { Line3, Matrix4, Quaternion, Vector3 } from 'three'
import { tuneCloth } from 'smooth-physics'
import { createThreeCloth } from 'smooth-physics/three'
import type { ThreeClothSpec, ThreeColliderSpec } from 'smooth-physics/three'

import { createSecondaryMotion } from '../../../src/stage/secondary-motion.ts'
import { fitCapsules } from './body-capsules.ts'
import type { Capsule } from './body-capsules.ts'
import { piecesOf } from './chains.ts'
import type { Piece } from './chains.ts'
import type { Air, Motion } from './motion.ts'

type Settings = NonNullable<ThreeClothSpec['settings']>

/** Substeps a second, whatever the display's rate. */
const STEPS_A_SECOND = 120
const MOST_STEPS = 5

// The plugin's breeze is a share of a spring's pull. This is that pull here, in m/s², set so that the
// same slider moves both variants by about as much.
const WIND: Readonly<Record<Piece['kind'], number>> = { skirt: 28, 'back hair': 12, strands: 7 }

const TUNING: Readonly<Record<Piece['kind'], Settings>> = {
  skirt: {
    gravity: 5,
    gravityFalloff: 0.7,
    damping: 0.08,
    radius: [0.008, 0.016],
    stiffness: [1, 0.7],
    bendingStiffness: 0.05,
    restoration: { stiffness: [0.03, 0.01], velocityDamping: 0.2 },
    angleLimit: { degrees: [30, 60] },
    collision: { mode: 'edge', friction: 0.05 },
  },
  'back hair': {
    gravity: 5,
    gravityFalloff: 0.8,
    damping: 0.1,
    radius: [0.004, 0.008],
    stiffness: [1, 0.8],
    bendingStiffness: 0.05,
    restoration: { stiffness: [0.06, 0.02], velocityDamping: 0.3 },
    angleLimit: { degrees: [25, 60] },
    collision: { mode: 'edge', friction: 0.05 },
  },
  strands: {
    gravity: 5,
    gravityFalloff: 0.9,
    damping: 0.1,
    radius: [0.003, 0.006],
    stiffness: 1,
    restoration: { stiffness: [0.06, 0.02], velocityDamping: 0.3 },
    angleLimit: { degrees: [20, 50] },
    collision: { mode: 'edge', friction: 0.05 },
  },
}

const MEETS: Readonly<Record<Piece['kind'], RegExp>> = {
  skirt: /hips|Leg/u,
  'back hair': /head|neck|chest|spine|UpperArm/iu,
  strands: /head|neck|chest/iu,
}

// The plugin's own test for bones of the body itself, which stay on its springs in both variants
const FLESH = /breast|bust|oppai|mune|胸|乳/iu

// How near a piece at rest comes to a capsule's axis, less the piece's own thickness
function room(piece: Piece, { start, end }: Capsule, thickness: number): number {
  const axis = new Line3(start, end)
  const gaps = piece.chains.flatMap((chain) => {
    const joints = chain.map((bone) => bone.getWorldPosition(new Vector3()))
    // The root is pinned, so only what hangs below it can be pushed
    return joints.slice(1).flatMap((joint, i) =>
      [joint, joint.clone().lerp(joints[i] ?? joint, 0.5)].map((at) =>
        axis.closestPointToPoint(at, true, new Vector3()).distanceTo(at),
      ),
    )
  })
  return Math.min(...gaps) - thickness
}

// A capsule that holds a piece's rest shape inside it would throw the piece out, so it shrinks to fit
function collidersFor(piece: Piece, capsules: readonly Capsule[]): ThreeColliderSpec[] {
  const radius = TUNING[piece.kind].radius
  const thickness = Array.isArray(radius) ? Number(radius[1]) : 0
  return capsules.flatMap((capsule): ThreeColliderSpec[] => {
    if (!MEETS[piece.kind].test(capsule.part)) return []
    const widest = Math.max(capsule.radius, capsule.endRadius)
    const fit = Math.min(1, room(piece, capsule, thickness) / widest)
    if (fit < 0.3) return []
    const { object } = capsule
    const span = capsule.start.distanceTo(capsule.end)
    const [near, far] = [capsule.radius * fit, capsule.endRadius * fit]
    if (span < 1e-4) return [{ object, shape: 'sphere', radius: near }]
    return [
      {
        object,
        shape: 'capsule',
        radius: near,
        endRadius: far,
        // Its length counts both end caps
        length: span + near + far,
        // Its first cap is centred on the object, and the rest runs down the axis unless reversed
        align: 'start',
        reverse: true,
      },
    ]
  })
}

/**
 * Variant B: the same chains as cloth. Skirts are linked in a ring and back hair side to side, and
 * whole segments, not only joints, meet capsules fitted to the body.
 */
export function sideLinkedCloth(vrm: VRM, air: Air): Motion {
  const springs = vrm.springBoneManager
  if (!springs) return { counts: { chains: 0, along: 0, across: 0, groups: 'none' }, update: () => {} }
  const flesh = [...springs.joints].filter(({ bone }) => FLESH.test(bone.name))
  const fleshBones = new Set(flesh.map(({ bone }) => bone))
  const capsules = fitCapsules(vrm)
  const pieces = piecesOf(vrm).filter(({ chains }) => !chains.some(([root]) => root && fleshBones.has(root)))
  // What is left in the manager is the flesh, which the plugin's module goes on moving
  for (const joint of springs.joints) {
    if (fleshBones.has(joint.bone)) continue
    springs.deleteJoint(joint)
    // three-vrm turns this off for its joints, and the cloth writes a bone's place and turn, not its matrix
    joint.bone.matrixAutoUpdate = true
  }
  const body = createSecondaryMotion(vrm, air.wind)

  const colliders: ThreeColliderSpec[] = []
  const cloths = pieces.map((piece, i): ThreeClothSpec => {
    const own = collidersFor(piece, capsules)
    const first = colliders.push(...own) - own.length
    const joined = piece.chains.length > 2
    return {
      name: `${piece.kind} ${i + 1}`,
      bones: piece.chains.flatMap(([root]) => (root ? [root] : [])),
      anchor: piece.anchor,
      connection: !joined || piece.kind === 'strands' ? 'chains' : piece.kind === 'skirt' ? 'ring' : 'strip',
      colliders: own.map((_, at) => first + at),
      settings: TUNING[piece.kind],
      ...(piece.kind === 'skirt' && joined ? { normals: 'outward' as const } : {}),
    }
  })
  const cloth = createThreeCloth({
    three: { Matrix4, Quaternion, Vector3 },
    root: vrm.scene,
    spec: { cloths, colliders },
    options: { frequency: STEPS_A_SECOND, maxStepsPerFrame: MOST_STEPS },
  })

  // Added to each particle's speed, as the solver's own push reaches a whole cloth alike
  const blow = (delta: number): void => {
    const at = new Vector3()
    cloth.simulations.forEach((simulation, i) => {
      const { mesh, positions, velocities, axes, timing } = simulation
      // As long as the steps this frame will run, not the frame itself: a frame runs one or two, and an
      // even push on uneven steps shakes the cloth
      const step = cloth.system.simulationDeltaTime
      const steps = Math.min(MOST_STEPS, Math.trunc((timing.time + delta - timing.stepTime) / step))
      const pull = WIND[pieces[i]?.kind ?? 'strands'] * steps * step
      for (let particle = 0; particle < simulation.particleCount; particle += 1) {
        if ((mesh.parentIndices[particle] ?? -1) < 0) continue
        // The solver counts x the other way
        at.set(-(positions[particle * 3] ?? 0), positions[particle * 3 + 1] ?? 0, positions[particle * 3 + 2] ?? 0)
        const { x, y, z } = air.wind(0, at)
        const push = axes.vectorToSolver([x * pull, y * pull, z * pull])
        for (let axis = 0; axis < 3; axis += 1) velocities[particle * 3 + axis]! += push[axis] ?? 0
      }
    })
  }

  let along = flesh.length
  let across = 0
  for (const { mesh, distanceData, particleCount } of cloth.simulations) {
    for (let from = 0; from < particleCount; from += 1) {
      for (let at = distanceData.start[from] ?? 0; at < (distanceData.start[from + 1] ?? 0); at += 1) {
        const to = distanceData.data[at] ?? 0
        if (to < from) continue
        if (mesh.parentIndices[to] === from || mesh.parentIndices[from] === to) along += 1
        else across += 1
      }
    }
  }
  const count = (kind: Piece['kind']): number[] =>
    pieces.filter((piece) => piece.kind === kind).map(({ chains }) => chains.length)
  const fleshChains = flesh.filter(({ bone }) => !(bone.parent && fleshBones.has(bone.parent))).length
  const groups = [
    `skirt rings [${count('skirt').join(', ')}]`,
    `hair sheets [${count('back hair').join(', ')}]`,
    `strands ${count('strands').reduce((sum, each) => sum + each, 0)}`,
    `left on springs ${fleshChains}`,
  ].join(' · ')
  // For checks from outside the page, and for trying settings live
  Object.assign(vrm.scene.userData, { cloth, pieces, capsules, colliders, tuneCloth, WIND })
  return {
    counts: { chains: pieces.reduce((sum, { chains }) => sum + chains.length, fleshChains), along, across, groups },
    update: (delta) => {
      cloth.restore()
      body.update(delta)
      blow(delta)
      cloth.update({ deltaTime: delta, root: vrm.scene })
    },
  }
}
