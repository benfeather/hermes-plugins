import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'

import { createVitals } from '../src/stage/vitals.ts'
import type { Spectrum } from '../src/speech/lip-sync.ts'
import type { Body } from './support/body.ts'
import { standingBody } from './support/body.ts'
import { vowel } from './support/vowel.ts'

const AHEAD = new Vector3(0, 1.4, 3)
const TO_ITS_LEFT = new Vector3(3, 1.4, 0)

const spread = (values: readonly number[]): number => Math.max(...values) - Math.min(...values)

// Measures a body after each frame of some seconds
function watch<Seen>(body: Body, seconds: number, see: () => Seen, watcher?: Vector3): Seen[] {
  const vitals = createVitals(body.vrm, () => 0.3)
  return Array.from({ length: seconds * 60 }, () => {
    vitals.update(1 / 60, watcher)
    return see()
  })
}

describe.each(['0', '1'] as const)('in a VRM %s file', (version) => {
  it('breathes: the shoulders rise and fall together, and the head stays level', () => {
    const body = standingBody(version)
    const seen = watch(body, 20, () => ({
      shoulders:
        (body.place('leftUpperArm').y + body.place('rightUpperArm').y) / 2 - body.place('chest').y,
      head: body.facing('head').y - body.facing('spine').y,
    }))
    expect(spread(seen.map(({ shoulders }) => shoulders))).toBeGreaterThan(0.002)
    expect(spread(seen.map(({ head }) => head))).toBeLessThan(0.001)
  })

  it('shifts its weight from side to side over planted feet', () => {
    const body = standingBody(version)
    const seen = watch(body, 30, () => ({
      hips: body.place('hips').x,
      foot: body.place('leftFoot'),
      other: body.place('rightFoot'),
    }))
    expect(spread(seen.map(({ hips }) => hips))).toBeGreaterThan(0.01)
    for (const { foot, other } of seen) {
      expect(foot.distanceTo(new Vector3(0.08, 0.08, 0))).toBeLessThan(0.002)
      expect(other.distanceTo(new Vector3(-0.08, 0.08, 0))).toBeLessThan(0.004)
    }
  })

  it('turns its head part of the way to a watcher, and its eyes the rest', () => {
    const body = standingBody(version)
    watch(body, 3, () => {}, TO_ITS_LEFT)
    const turned = body.facing('head').angleTo(new Vector3(0, 0, 1))
    expect(body.facing('head').x).toBeGreaterThan(0.1)
    expect(turned).toBeLessThan(Math.PI / 4)
    const eyes = body.vrm.lookAt!.getLookAtWorldDirection(new Vector3())
    expect(eyes.angleTo(TO_ITS_LEFT.clone().sub(body.place('head')))).toBeLessThan(0.05)
    watch(body, 3, () => {}, AHEAD)
    expect(Math.abs(body.facing('head').x)).toBeLessThan(0.05)
  })
})

it('leaves the pose of its clip as it was, however long it runs', () => {
  const body = standingBody('1')
  body.posed('leftUpperArm').rotation.z = -1.2
  body.posed('hips').position.x = 0.1
  watch(body, 30, () => {}, TO_ITS_LEFT)
  expect(body.posed('leftUpperArm').rotation.z).toBeCloseTo(-1.2, 10)
  expect(body.posed('hips').position.x).toBe(0.1)
  expect(body.posed('head').quaternion.w).toBe(1)
})

it('shuts the eyes when it blinks', () => {
  const body = standingBody('1')
  const seen = watch(body, 10, () => body.vrm.expressionManager!.getValue('blink') ?? 0)
  expect(Math.max(...seen)).toBeGreaterThan(0.9)
  expect(Math.min(...seen)).toBe(0)
})

it('opens the mouth with its voice alone, over a clip that moves it too, and still blinks', () => {
  const { vrm } = standingBody('1')
  const vitals = createVitals(vrm, () => 0.3)
  const heard = vowel(130, [730, 1090, 2440])
  // The widest the mouth and the most shut the eyes get in some seconds of a clip that opens the mouth
  const widest = (sound?: Spectrum): { readonly mouth: number; readonly blink: number } => {
    const seen = Array.from({ length: 600 }, () => {
      vrm.expressionManager!.setValue('oh', 1)
      vitals.update(1 / 60, undefined, sound)
      const value = (name: string): number => vrm.expressionManager!.getValue(name) ?? 0
      return { mouth: Math.max(value('aa'), value('oh')), blink: value('blink') }
    })
    return {
      mouth: Math.max(...seen.map(({ mouth }) => mouth)),
      blink: Math.max(...seen.map(({ blink }) => blink)),
    }
  }
  expect(widest()).toMatchObject({ mouth: 0 })
  const talking = widest(heard)
  expect(talking.mouth).toBeGreaterThan(0.4)
  expect(talking.blink).toBeGreaterThan(0.9)
})
