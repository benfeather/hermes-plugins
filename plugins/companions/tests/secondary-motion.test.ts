import { Vector3 } from 'three'
import { expect, it } from 'vitest'

import { createSecondaryMotion } from '../src/stage/secondary-motion.ts'
import { breeze } from '../src/stage/wind.ts'
import { springModel, STIFF_HAIR } from './support/spring-model.ts'
import type { SpringModel } from './support/spring-model.ts'

const still = (): Vector3 => new Vector3()

// Turns the head to and fro for some seconds, seen at a frame rate
function nod(model: SpringModel, rate: number, seconds: number): Vector3 {
  const motion = createSecondaryMotion(model)
  // Both rates start from one pose
  motion.update(0)
  for (let frame = 1; frame <= seconds * rate; frame += 1) {
    model.head.rotation.z = Math.sin((frame / rate) * 5) * 0.5
    motion.update(1 / rate)
  }
  return model.tip()
}

// How far the tip travels over some seconds under a head that does not move
function travel(model: SpringModel, update: (delta: number) => void, seconds: number): number {
  let travelled = 0
  let last = model.tip()
  for (let frame = 0; frame < seconds * 60; frame += 1) {
    update(1 / 60)
    const next = model.tip()
    travelled += next.distanceTo(last)
    last = next
  }
  return travelled
}

// Seconds until a lock left behind by a turn of the head hangs still
function settling(model: SpringModel, update: (delta: number) => void): number {
  update(1 / 60)
  model.head.rotation.z = 0.5
  const places = Array.from({ length: 600 }, () => {
    update(1 / 60)
    return model.tip()
  })
  const rest = model.tip()
  return places.findLastIndex((place) => place.distanceTo(rest) > 0.005) / 60
}

it('reaches the same pose at 60 and at 120 frames a second', () => {
  for (const seconds of [0.5, 1.3, 4]) {
    const slow = nod(springModel(STIFF_HAIR), 60, seconds)
    const fast = nod(springModel(STIFF_HAIR), 120, seconds)
    expect(fast.distanceTo(slow)).toBeLessThan(1e-4)
  }
})

it('moves smoothly on a screen faster than its steps', () => {
  const model = springModel(STIFF_HAIR)
  const motion = createSecondaryMotion(model, still)
  motion.update(1 / 60)
  model.head.rotation.z = 0.5
  motion.update(1 / 60)
  let last = model.tip()
  const moves = Array.from({ length: 3 }, () => {
    motion.update(1 / 240)
    const next = model.tip()
    const move = next.distanceTo(last)
    last = next
    return move
  })
  expect(Math.max(...moves)).toBeLessThan(Math.min(...moves) * 2)
})

it('gives up time a stalled page lost', () => {
  const stalled = springModel(STIFF_HAIR)
  createSecondaryMotion(stalled).update(3600)
  expect(stalled.tip().distanceTo(springModel(STIFF_HAIR).tip())).toBeLessThan(0.05)
})

it('blows hair about under a still head, until the wind drops', () => {
  const model = springModel(STIFF_HAIR)
  let blowing = true
  const { update } = createSecondaryMotion(model, (time, place) =>
    blowing ? breeze(time, place) : still(),
  )
  expect(travel(model, update, 10)).toBeGreaterThan(0.05)
  blowing = false
  travel(model, update, 10)
  expect(travel(model, update, 10)).toBeLessThan(1e-4)
})

it('slows hair that ships stiff, and leaves soft hair as its author made it', () => {
  const soft = { stiffness: 0.02, gravityPower: 0.01, dragForce: 0.1 }
  const shipped = springModel(STIFF_HAIR)
  const untouched = settling(shipped, (delta) => {
    shipped.springBoneManager.update(delta)
  })
  const slowed = springModel(STIFF_HAIR)
  const { update } = createSecondaryMotion(slowed, still)
  expect(settling(slowed, update)).toBeGreaterThan(untouched * 1.5)
  const model = springModel(soft)
  createSecondaryMotion(model)
  for (const { settings } of model.springBoneManager.joints) expect(settings).toMatchObject(soft)
})

it('neither softens nor blows on a body part that has springs', () => {
  const model = springModel(STIFF_HAIR, 'J_Sec_L_Bust1')
  const { update } = createSecondaryMotion(model)
  expect(travel(model, update, 5)).toBeLessThan(1e-4)
  for (const { settings } of model.springBoneManager.joints)
    expect(settings).toMatchObject(STIFF_HAIR)
})

it('does nothing for a model without springs', () => {
  const { scene } = springModel(STIFF_HAIR)
  expect(() => {
    createSecondaryMotion({ scene }).update(1)
  }).not.toThrow()
})
