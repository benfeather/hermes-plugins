import { expect, it } from 'vitest'

import { armDepthMeter } from '../src/stage/arm-depth.ts'
import { clipFitter } from '../src/stage/arm-offset.ts'
import { hangingArms, madeUpBody } from './support/made-up-body.ts'

// The limit arm-check.ts holds the real models to
const LIMIT = 0.01
// As close as the default clips hold an arm
const HANGING = (7 * Math.PI) / 180

it('reads arms that hang inside a wide body as deep, and beside a slim one as clear', () => {
  const wide = madeUpBody(0.2)
  const slim = madeUpBody(0.09)
  expect(armDepthMeter(wide)(hangingArms(wide, HANGING))).toBeGreaterThan(0.03)
  expect(armDepthMeter(slim)(hangingArms(slim, HANGING))).toBeLessThan(0)
})

it('finds the arms clear once the clip is fitted, whichever way the body is built', () => {
  for (const facing of [1, -1] as const) {
    const vrm = madeUpBody(0.15, facing)
    const clip = hangingArms(vrm, HANGING)
    const depthOf = armDepthMeter(vrm)
    expect(depthOf(clip)).toBeGreaterThan(0.02)
    expect(depthOf(clipFitter(vrm)(clip))).toBeLessThan(LIMIT)
  }
})
