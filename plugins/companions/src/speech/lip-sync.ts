// Finds the mouth shape of a sound. Loudness opens the mouth, and the sound's two lowest formants, the
// resonances of the throat and mouth, say which vowel it opens into.

/** A moment of sound, as an `AnalyserNode` gives it. */
export interface Spectrum {
  /** The waveform. */
  readonly samples: Float32Array
  /** How loud each frequency is, in decibels, in even steps from 0 to half the sample rate. */
  readonly levels: Float32Array
  readonly sampleRate: number
}

/** The mouth shapes every VRM avatar has, named after its vowels. */
export const VOWELS = ['aa', 'ih', 'ou', 'ee', 'oh'] as const
/** One of those shapes. */
export type Vowel = (typeof VOWELS)[number]

/** How far the mouth is in each shape, from 0 to 1. All are 0 when it is closed. */
export type MouthShape = Readonly<Record<Vowel, number>>

/** Moves the mouth on by some seconds towards the shape of a sound, or towards closed without one. */
export type LipSync = (delta: number, heard: Spectrum | undefined) => MouthShape

const CLOSED: MouthShape = { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 }

// Each vowel's formants in Hz, between a man's and a woman's
const FORMANTS: Readonly<Record<Vowel, readonly [first: number, second: number]>> = {
  aa: [850, 1200],
  ih: [400, 2000],
  ou: [350, 800],
  ee: [300, 2300],
  oh: [500, 900],
}

// Where each formant is looked for, in Hz. They overlap, as the second one of "oh" is low
const FIRST_FORMANT = [200, 1100] as const
const SECOND_FORMANT = [900, 3000] as const

// The loudness at which the mouth starts to open and is wide open, in decibels
const QUIET = -50
const LOUD = -12

// Seconds the mouth takes to go most of the way into a shape, and out of it
const OPENING = 0.03
const CLOSING = 0.08

function openness(samples: Float32Array): number {
  let power = 0
  for (const sample of samples) power += sample ** 2
  const loudness = 10 * Math.log10(power / samples.length)
  const part = Math.min(Math.max((loudness - QUIET) / (LOUD - QUIET), 0), 1)
  return part ** 2 * (3 - 2 * part)
}

// The loudest frequency in a range, over a few steps at a time: alone, a step may miss the voice's tone
function loudest(
  { levels, sampleRate }: Spectrum,
  [lowest, highest]: readonly [number, number],
): number {
  const step = sampleRate / 2 / levels.length
  let best = Number.NEGATIVE_INFINITY
  let frequency = lowest
  for (let index = Math.round(lowest / step); index <= highest / step; index += 1) {
    let level = 0
    for (const near of levels.subarray(index - 2, index + 3)) level += near
    if (level > best) {
      best = level
      frequency = index * step
    }
  }
  return frequency
}

// How much a sound is like each vowel, in shares of 1 that favour the closest
function likeness(sound: Spectrum): MouthShape {
  const first = loudest(sound, FIRST_FORMANT)
  const second = loudest(sound, SECOND_FORMANT)
  const closeness = VOWELS.map((vowel) => {
    const [itsFirst, itsSecond] = FORMANTS[vowel]
    const distance = Math.log(first / itsFirst) ** 2 + Math.log(second / itsSecond) ** 2
    return (distance + 0.001) ** -2
  })
  const total = closeness.reduce((sum, share) => sum + share, 0)
  const [aa = 0, ih = 0, ou = 0, ee = 0, oh = 0] = closeness.map((share) => share / total)
  return { aa, ih, ou, ee, oh }
}

/**
 * Creates a lip sync, with the mouth closed.
 * @returns The lip sync.
 */
export function createLipSync(): LipSync {
  let shape = CLOSED
  return (delta, heard) => {
    const open = heard === undefined ? 0 : openness(heard.samples)
    const target = heard === undefined || open === 0 ? CLOSED : likeness(heard)
    const towards = (vowel: Vowel): number => {
      const change = target[vowel] * open - shape[vowel]
      return shape[vowel] + change * (1 - Math.exp(-delta / (change > 0 ? OPENING : CLOSING)))
    }
    shape = {
      aa: towards('aa'),
      ih: towards('ih'),
      ou: towards('ou'),
      ee: towards('ee'),
      oh: towards('oh'),
    }
    return shape
  }
}
