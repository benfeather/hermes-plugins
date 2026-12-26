import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'
import { AnimationClip, Quaternion, Vector3 } from 'three'
import type { KeyframeTrack } from 'three'

import { torsoSurface } from './torso.ts'

/** The measurements, in metres, that size a body's arm offset. */
export interface Build {
  /** From the body's middle out to the shoulder joint. */
  readonly shoulder: number
  /** From the shoulder joint to the elbow. */
  readonly elbow: number
  /** From the shoulder joint to the fingertips. */
  readonly reach: number
  /** The torso's half width at each distance below the shoulder joints. */
  readonly profile: readonly { readonly drop: number; readonly halfWidth: number }[]
}

/** An upper arm, as a clip knows it. */
export interface UpperArm {
  /** The name of the bone's node. */
  readonly node: string
  /** The side of the body it is on: 1 towards +X, -1 towards -X. */
  readonly side: number
}

const FORWARD = new Vector3(0, 0, 1)

// How close to straight down the bundled idle clip holds an arm, measured shoulder to fingertip
const HANG = (7 * Math.PI) / 180
// The gap an arm's bone needs beside the torso, for its own thickness, per metre below the shoulder
const CLEARANCE = 0.06
// Past this an arm looks held out. The widest of the ten bodies measured needs 18 degrees.
const MOST = (30 * Math.PI) / 180

/**
 * Sizes a body's arm offset: how much further out its upper arms must turn for an arm that hangs as
 * the default clips hold it to clear the torso.
 * @param build - The body's measurements.
 * @returns The offset, in radians: 0 for a body that is already clear.
 */
export function armOffset({ shoulder, elbow, reach, profile }: Build): number {
  const needed = profile
    // Above the middle of the upper arm, the arm is part of the shoulder
    .filter(({ drop }) => drop > elbow / 2 && drop < reach)
    .map(({ drop, halfWidth }) => Math.atan((halfWidth - shoulder) / drop + CLEARANCE))
  return Math.min(Math.max(HANG, ...needed) - HANG, MOST)
}

/**
 * Turns the upper arms outward through a whole clip. The offset is in the clip's own keyframes, so
 * it fades with the clip, and whatever moves the bones after the clip adds to it.
 * @param clip - The clip.
 * @param arms - The upper arms.
 * @param angle - The arm offset, in radians.
 * @returns A new clip.
 */
export function spreadArms(
  clip: AnimationClip,
  arms: readonly UpperArm[],
  angle: number,
): AnimationClip {
  const spread = (track: KeyframeTrack): KeyframeTrack => {
    const arm = arms.find(({ node }) => track.name === `${node}.quaternion`)
    const turned = track.clone()
    if (!arm) return turned
    const outward = new Quaternion().setFromAxisAngle(FORWARD, arm.side * angle)
    const pose = new Quaternion()
    for (let at = 0; at < turned.values.length; at += 4)
      pose.fromArray(turned.values, at).premultiply(outward).toArray(turned.values, at)
    return turned
  }
  return new AnimationClip(clip.name, clip.duration, clip.tracks.map(spread), clip.blendMode)
}

function placeOf(vrm: VRM, bone: VRMHumanBoneName): Vector3 | undefined {
  return vrm.humanoid.getNormalizedBoneNode(bone)?.getWorldPosition(new Vector3())
}

function buildOf(vrm: VRM): Build | undefined {
  const joints = (['UpperArm', 'LowerArm', 'Hand', 'MiddleDistal'] as const)
    .map((joint) => placeOf(vrm, `left${joint}`))
    .filter((place) => place !== undefined)
  const [shoulder, elbow] = joints
  if (!shoulder || !elbow) return undefined
  return {
    shoulder: Math.abs(shoulder.x),
    elbow: shoulder.distanceTo(elbow),
    reach: joints.slice(1).reduce((sum, at, i) => sum + at.distanceTo(joints[i] ?? at), 0),
    profile: torsoSurface(vrm).map(({ x, y }) => ({
      drop: shoulder.y - y,
      halfWidth: Math.abs(x),
    })),
  }
}

/**
 * Measures an avatar, and fits clips to its body by its arm offset.
 * @param vrm - The avatar, as loaded: in its rest pose, at the origin.
 * @returns A function that fits one of the avatar's clips.
 */
export function clipFitter(vrm: VRM): (clip: AnimationClip) => AnimationClip {
  vrm.scene.updateWorldMatrix(true, true)
  const build = buildOf(vrm)
  const angle = build ? armOffset(build) : 0
  const arms = (['leftUpperArm', 'rightUpperArm'] as const).flatMap((bone) => {
    const arm = vrm.humanoid.getNormalizedBoneNode(bone)
    // A VRM 0 body is built facing the other way, so its left arm is on the other side
    return arm ? [{ node: arm.name, side: Math.sign(arm.position.x) }] : []
  })
  return (clip) => spreadArms(clip, arms, angle)
}
