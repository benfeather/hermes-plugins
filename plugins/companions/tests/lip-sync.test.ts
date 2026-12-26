import { expect, it } from 'vitest'

import { createLipSync, VOWELS } from '../src/speech/lip-sync.ts'
import type { MouthShape, Spectrum } from '../src/speech/lip-sync.ts'
import { silence, vowel } from './support/vowel.ts'

const FRAME = 1 / 60

// The mouth after some seconds of one sound
function hold(heard: Spectrum | undefined, seconds = 0.5, lipSync = createLipSync()): MouthShape {
  let shape = lipSync(0, heard)
  for (let time = 0; time < seconds; time += FRAME) shape = lipSync(FRAME, heard)
  return shape
}

const widest = (shape: MouthShape): string =>
  VOWELS.toSorted((one, other) => shape[other] - shape[one])[0]!
const total = (shape: MouthShape): number => VOWELS.reduce((sum, name) => sum + shape[name], 0)

it.each([undefined, silence])('keeps the mouth closed in silence', (nothing) => {
  expect(total(hold(nothing))).toBe(0)
})

// Average formants of men and women, after Peterson and Barney (1952), at voices of their pitch
it.each([
  [130, 'aa', [730, 1090, 2440]],
  [212, 'aa', [850, 1220, 2810]],
  [130, 'ou', [300, 870, 2240]],
  [180, 'ou', [370, 950, 2670]],
  [130, 'ee', [270, 2290, 3010]],
  [212, 'ee', [310, 2790, 3310]],
  [130, 'oh', [570, 840, 2410]],
  [212, 'oh', [590, 920, 2710]],
  [130, 'ih', [390, 1990, 2550]],
] as const)('at %i Hz, opens into the shape of "%s"', (pitch, name, formants) => {
  const shape = hold(vowel(pitch, formants))
  expect(widest(shape)).toBe(name)
  expect(shape[name]).toBeGreaterThan(0.4)
})

it('opens wider for a louder sound', () => {
  const formants = [730, 1090, 2440]
  expect(hold(vowel(130, formants, 0.02)).aa).toBeLessThan(hold(vowel(130, formants, 0.2)).aa)
})

it('closes soon after the sound ends, without a jump', () => {
  const lipSync = createLipSync()
  const open = total(hold(vowel(130, [730, 1090, 2440]), 0.5, lipSync))
  expect(total(lipSync(FRAME, undefined))).toBeGreaterThan(open / 2)
  expect(total(hold(undefined, 0.5, lipSync))).toBeLessThan(0.01)
})
