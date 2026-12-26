// From pixiv's three-vrm 3.7.0, examples/humanoidAnimation/loadMixamoAnimation.js, under the MIT licence
// in LICENSE beside this file. Changed: typed, split into functions, reads bytes rather than a URL,
// fetches no texture, takes a rig whose names are numbered (`mixamorig7:Hips`), moves the hips alone, and
// says when a file is not from Mixamo.
import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'
import {
  AnimationClip,
  LoadingManager,
  Quaternion,
  QuaternionKeyframeTrack,
  VectorKeyframeTrack,
} from 'three'
import type { KeyframeTrack, Object3D } from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'

import { MIXAMO_BONES } from './mixamo-bones.ts'

// The name of the animation in every Mixamo download
const ANIMATION = 'mixamo.com'
const FBX_STARTS = ['Kaydara FBX Binary', '; FBX']

/**
 * Tells an FBX file from any other, by how it starts.
 * @param file - The file's bytes.
 * @returns Whether it is an FBX file, binary or text.
 */
export function isFbx(file: ArrayBuffer): boolean {
  const start = new TextDecoder().decode(file.slice(0, 32))
  return FBX_STARTS.some((each) => start.startsWith(each))
}

// A download with its character names textures, which nothing here shows
function parse(file: ArrayBuffer): Object3D {
  const manager = new LoadingManager().setURLModifier(() => 'data:,')
  return new FBXLoader(manager).parse(file, '')
}

function humanBone(rigBone: string): VRMHumanBoneName | undefined {
  // The loader leaves the colon out of a bone's name
  const name = /^mixamorig\d*(?<name>[A-Z]\w*)$/u.exec(rigBone)?.groups?.['name']
  return name === undefined ? undefined : MIXAMO_BONES.get(name)
}

// How to turn a track's x and z for the avatar. A VRM 0 body is built facing the other way.
function flipOf(vrm: VRM): 1 | -1 {
  return vrm.meta.metaVersion === '0' ? -1 : 1
}

// A rig's bones have turns of their own at rest, and a normalized humanoid's have none
function turnTrack(
  track: KeyframeTrack,
  rigBone: Object3D,
  node: string,
  flip: number,
): KeyframeTrack {
  const fromRest = rigBone.getWorldQuaternion(new Quaternion()).invert()
  const parent = rigBone.parent?.getWorldQuaternion(new Quaternion()) ?? new Quaternion()
  const values = Array.from(track.values)
  const turn = new Quaternion()
  for (let at = 0; at < values.length; at += 4) {
    turn.fromArray(values, at).premultiply(parent).multiply(fromRest)
    turn.set(turn.x * flip, turn.y, turn.z * flip, turn.w).toArray(values, at)
  }
  return new QuaternionKeyframeTrack(`${node}.quaternion`, Array.from(track.times), values)
}

// The hips move in proportion to their height at rest, which keeps the feet on the floor
function hipsTrack(track: KeyframeTrack, rigHips: Object3D, vrm: VRM, node: string): KeyframeTrack {
  const height = vrm.humanoid.normalizedRestPose.hips?.position?.[1] ?? 0
  const scale = height / rigHips.position.y
  const flip = flipOf(vrm)
  const values = Array.from(track.values, (value, i) => value * scale * (i % 3 === 1 ? 1 : flip))
  return new VectorKeyframeTrack(`${node}.position`, Array.from(track.times), values)
}

/**
 * Reads a clip from a Mixamo FBX file's bytes, fitted to one avatar's bones.
 * @param file - The file's bytes.
 * @param vrm - The avatar that will play it.
 * @returns The clip.
 * @throws {TypeError} When the FBX is not an animation from Mixamo.
 */
export function loadMixamoClip(file: ArrayBuffer, vrm: VRM): AnimationClip {
  const rig = parse(file)
  const motion = rig.animations.find(({ name }) => name === ANIMATION)
  const tracks = (motion?.tracks ?? []).flatMap((track) => {
    const [rigName = '', property] = track.name.split('.')
    const bone = humanBone(rigName)
    const rigBone = rig.getObjectByName(rigName)
    const node = bone && vrm.humanoid.getNormalizedBoneNode(bone)?.name
    if (node === undefined || !rigBone) return []
    if (property === 'quaternion') return [turnTrack(track, rigBone, node, flipOf(vrm))]
    if (property === 'position' && bone === 'hips') return [hipsTrack(track, rigBone, vrm, node)]
    return []
  })
  if (!motion || tracks.length === 0)
    throw new TypeError('A clip is an FBX file, but not an animation from Mixamo.')
  return new AnimationClip(motion.name, motion.duration, tracks)
}
