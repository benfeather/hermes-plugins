import type { VRMHumanBoneName } from '@pixiv/three-vrm'
import { AnimationMixer, Vector3 } from 'three'
import { expect, it } from 'vitest'

import { clipLoader } from '../src/stage/clip-files.ts'
import { createLoader } from '../src/stage/vrm-files.ts'
import { standingBody } from './support/body.ts'
import { asciiFbx, binaryFbx } from './support/fbx-file.ts'
import { madeUpMixamo, SECONDS } from './support/made-up-mixamo.ts'

interface Posed {
  readonly place: (bone: VRMHumanBoneName) => Vector3
  readonly facing: () => Vector3
  /** Which way one bone lies from another. */
  readonly way: (from: VRMHumanBoneName, to: VRMHumanBoneName) => Vector3
}

// A body in the pose that a file's clip gives it at a time
async function posed(version: '0' | '1', file: Uint8Array, time: number): Promise<Posed> {
  const { vrm, place, facing } = standingBody(version)
  for (const [bone, { node }] of Object.entries(vrm.humanoid.normalizedHumanBones)) node.name = bone
  const bytes = new Uint8Array(file).buffer
  const clip = await clipLoader(vrm, createLoader(), () => Promise.resolve(bytes))('/a')
  const mixer = new AnimationMixer(vrm.scene)
  mixer.clipAction(clip).play()
  mixer.setTime(time)
  vrm.humanoid.update()
  vrm.scene.updateWorldMatrix(true, true)
  return {
    place,
    facing: () => facing('hips'),
    way: (from, to) => place(to).sub(place(from)).normalize(),
  }
}

// How far a place or a direction is from where it should be
function gap(actual: Vector3, expected: readonly [number, number, number]): number {
  return actual.distanceTo(new Vector3(...expected))
}
const NEAR = 1e-3

const versions = ['0', '1'] as const
const fbx = binaryFbx(madeUpMixamo())

it.each(versions)('stands a VRM %s body as it stands at rest, facing ahead', async (version) => {
  const { place, facing } = await posed(version, fbx, 0)
  const rest = standingBody(version)
  expect(gap(facing(), [0, 0, 1])).toBeLessThan(NEAR)
  for (const bone of ['hips', 'leftFoot', 'rightFoot', 'leftHand', 'rightHand'] as const)
    expect(place(bone).distanceTo(rest.place(bone))).toBeLessThan(NEAR)
})

it.each(versions)(
  'turns the hips and the limbs of a VRM %s body as the rig does',
  async (version) => {
    const { facing, way } = await posed(version, fbx, SECONDS / 2)
    // Turned to its own left, the thigh it raises points where it faces
    expect(gap(facing(), [1, 0, 0])).toBeLessThan(NEAR)
    expect(gap(way('leftUpperLeg', 'leftFoot'), [1, 0, 0])).toBeLessThan(NEAR)
    expect(gap(way('rightUpperLeg', 'rightFoot'), [0, -1, 0])).toBeLessThan(NEAR)
    expect(gap(way('leftUpperArm', 'leftLowerArm'), [0, 0, -1])).toBeLessThan(NEAR)
    expect(gap(way('leftLowerArm', 'leftHand'), [0, 1, 0])).toBeLessThan(NEAR)
  },
)

it.each(versions)(
  'moves the hips of a VRM %s body in proportion to its height',
  async (version) => {
    const { place } = await posed(version, fbx, SECONDS / 2)
    const { y } = standingBody(version).place('hips')
    expect(gap(place('hips'), [0, y / 2, y / 5])).toBeLessThan(NEAR)
  },
)

it.each([
  ['a text file', asciiFbx(madeUpMixamo())],
  ['a numbered rig', binaryFbx(madeUpMixamo({ prefix: 'mixamorig7:' }))],
])('reads %s too', async (_, file) => {
  const { facing, way } = await posed('1', file, SECONDS / 2)
  expect(gap(facing(), [1, 0, 0])).toBeLessThan(NEAR)
  expect(gap(way('leftUpperLeg', 'leftFoot'), [1, 0, 0])).toBeLessThan(NEAR)
})

it.each([{ animation: 'Take 001' }, { prefix: 'Bip001 ' }])(
  'refuses an FBX that is not from Mixamo: %o',
  async (options) => {
    await expect(posed('1', binaryFbx(madeUpMixamo(options)), 0)).rejects.toThrow(/Mixamo/u)
  },
)
