import { AnimationClip, Quaternion, QuaternionKeyframeTrack, Vector3 } from 'three'
import { expect, it } from 'vitest'

import { armOffset, spreadArms } from '../src/stage/arm-offset.ts'
import type { Build } from '../src/stage/arm-offset.ts'

// A torso of one width from the armpits to below the hands
function build(shoulder: number, halfWidth: number, reach = 0.5): Build {
  const profile = Array.from({ length: 80 }, (_, i) => ({ drop: i / 100, halfWidth }))
  return { shoulder, elbow: 0.2, reach, profile }
}

it('leaves a body alone that is already clear of its arms', () => {
  expect(armOffset(build(0.15, 0.12))).toBe(0)
})

it('turns the arms out further the wider the torso is', () => {
  const slim = armOffset(build(0.1, 0.16))
  const wide = armOffset(build(0.1, 0.2))
  expect(slim).toBeGreaterThan(0)
  expect(wide).toBeGreaterThan(slim)
})

it('turns the arms out further the narrower the shoulders are', () => {
  expect(armOffset(build(0.08, 0.18))).toBeGreaterThan(armOffset(build(0.12, 0.18)))
})

it('sizes a body the same at any scale', () => {
  const { shoulder, elbow, reach, profile } = build(0.1, 0.18)
  const doubled = {
    shoulder: shoulder * 2,
    elbow: elbow * 2,
    reach: reach * 2,
    profile: profile.map(({ drop, halfWidth }) => ({ drop: drop * 2, halfWidth: halfWidth * 2 })),
  }
  expect(armOffset(doubled)).toBeCloseTo(armOffset(build(0.1, 0.18)))
})

it('ignores a width the arms do not hang beside', () => {
  const plain = build(0.1, 0.16)
  const wideKnees = [...plain.profile, { drop: 0.9, halfWidth: 0.6 }]
  const wideShoulders = [{ drop: 0.02, halfWidth: 0.6 }, ...plain.profile]
  expect(armOffset({ ...plain, profile: wideKnees })).toBe(armOffset(plain))
  expect(armOffset({ ...plain, profile: wideShoulders })).toBe(armOffset(plain))
})

it('never raises the arms far, however wide the body', () => {
  expect(armOffset(build(0.1, 2))).toBeLessThan(Math.PI / 4)
})

// Where the arm points, once a clip that holds it straight down is spread
function pointing(side: 1 | -1, angle: number): Vector3 {
  const down = new Quaternion().setFromAxisAngle(new Vector3(0, 0, -side), Math.PI / 2)
  const held = [...down.toArray(), ...down.toArray()]
  const clip = new AnimationClip('hang', 1, [
    new QuaternionKeyframeTrack('arm.quaternion', [0, 1], held),
    new QuaternionKeyframeTrack('head.quaternion', [0, 1], held),
  ])
  const [arm, head] = spreadArms(clip, [{ node: 'arm', side }], angle).tracks
  expect([...head!.values]).toStrictEqual([...clip.tracks[1]!.values])
  return new Vector3(side, 0, 0).applyQuaternion(new Quaternion().fromArray(arm!.values, 4))
}

it('spreads each arm away from the body, whichever side it is on', () => {
  for (const side of [1, -1] as const) {
    const arm = pointing(side, Math.PI / 6)
    expect(arm.x * side).toBeCloseTo(0.5)
    expect(arm.y).toBeCloseTo(-Math.sqrt(3) / 2)
  }
})
