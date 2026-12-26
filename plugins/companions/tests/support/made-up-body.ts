import { VRM, VRMHumanoid } from '@pixiv/three-vrm'
import type { VRMHumanBones, VRMHumanBoneName } from '@pixiv/three-vrm'
import {
  AnimationClip,
  Bone,
  BoxGeometry,
  Float32BufferAttribute,
  Group,
  Quaternion,
  QuaternionKeyframeTrack,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
  Vector3,
} from 'three'

type Place = readonly [number, number, number]

const HIPS: Place = [0, 1, 0]
const CHEST: Place = [0, 1.2, 0]

function placesOf(facing: 1 | -1): ReadonlyMap<VRMHumanBoneName, Place> {
  return new Map<VRMHumanBoneName, Place>([
    ['hips', HIPS],
    ['spine', [0, 1.1, 0]],
    ['chest', CHEST],
    ['head', [0, 1.6, 0]],
    ...([facing, -facing] as const).flatMap((side, i) => {
      const name = i === 0 ? 'left' : 'right'
      return [
        [`${name}UpperLeg`, [side * 0.08, 0.95, 0]],
        [`${name}LowerLeg`, [side * 0.08, 0.5, 0]],
        [`${name}Foot`, [side * 0.08, 0.1, 0]],
        [`${name}UpperArm`, [side * 0.1, 1.45, 0]],
        [`${name}LowerArm`, [side * 0.35, 1.45, 0]],
        [`${name}Hand`, [side * 0.6, 1.45, 0]],
      ] as const
    }),
  ])
}

const PARENTS: Partial<Record<VRMHumanBoneName, VRMHumanBoneName>> = {
  spine: 'hips',
  chest: 'spine',
  head: 'chest',
  leftUpperLeg: 'hips',
  leftLowerLeg: 'leftUpperLeg',
  leftFoot: 'leftLowerLeg',
  rightUpperLeg: 'hips',
  rightLowerLeg: 'rightUpperLeg',
  rightFoot: 'rightLowerLeg',
  leftUpperArm: 'chest',
  leftLowerArm: 'leftUpperArm',
  leftHand: 'leftLowerArm',
  rightUpperArm: 'chest',
  rightLowerArm: 'rightUpperArm',
  rightHand: 'rightLowerArm',
}

// A box from the thighs to the shoulders, moved whole by the hips. Its sides are two triangles each,
// so what lies between their corners has to be read off the triangles.
function torso(halfWidth: number, bones: readonly Bone[]): SkinnedMesh {
  const geometry = new BoxGeometry(halfWidth * 2, 0.9, 0.2).translate(0, 1, 0)
  const { count } = geometry.getAttribute('position')
  const first = Array.from({ length: count * 4 }, (_, i) => (i % 4 === 0 ? 1 : 0))
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(first, 4))
  geometry.setAttribute(
    'skinIndex',
    new Uint16BufferAttribute(
      first.map(() => 0),
      4,
    ),
  )
  const mesh = new SkinnedMesh(geometry)
  mesh.bind(new Skeleton([...bones]))
  return mesh
}

/**
 * Makes an avatar up: a box for a torso, and a skeleton in a T-pose.
 * @param halfWidth - Half the torso's width, in metres. Its shoulders are 0.1 m from the middle.
 * @param facing - 1 for a body with its left arm towards +X, as VRM 1 has it, and -1 for VRM 0.
 * @returns The avatar.
 */
export function madeUpBody(halfWidth: number, facing: 1 | -1 = 1): VRM {
  const places = placesOf(facing)
  const nodes = new Map([...places.keys()].map((name) => [name, new Bone()]))
  const scene = new Group()
  for (const [name, node] of nodes) {
    const parent = PARENTS[name]
    const from = (parent && places.get(parent)) ?? [0, 0, 0]
    node.name = name
    node.position.fromArray([...(places.get(name) ?? from)]).sub(new Vector3(...from))
    ;((parent && nodes.get(parent)) ?? scene).add(node)
  }
  scene.updateMatrixWorld(true)
  scene.add(torso(halfWidth, [...nodes.values()]))
  const humanBones = Object.fromEntries([...nodes].map(([name, node]) => [name, { node }]))
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the map holds every required bone
  const humanoid = new VRMHumanoid(humanBones as unknown as VRMHumanBones)
  scene.add(humanoid.normalizedHumanBonesRoot)
  return new VRM({
    scene,
    humanoid,
    meta: {
      metaVersion: '1',
      name: 'made up',
      authors: [],
      licenseUrl: '',
    },
  })
}

/**
 * Makes a clip up that holds both arms still.
 * @param vrm - The avatar the clip is for.
 * @param out - How far from straight down the arms are, in radians.
 * @returns The clip.
 */
export function hangingArms(vrm: VRM, out: number): AnimationClip {
  const tracks = (['leftUpperArm', 'rightUpperArm'] as const).flatMap((bone) => {
    const node = vrm.humanoid.getNormalizedBoneNode(bone)
    if (!node) return []
    const angle = Math.sign(node.position.x) * (out - Math.PI / 2)
    const pose = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), angle).toArray()
    return [new QuaternionKeyframeTrack(`${node.name}.quaternion`, [0, 0.1], [...pose, ...pose])]
  })
  return new AnimationClip('hanging', 0.1, tracks)
}
