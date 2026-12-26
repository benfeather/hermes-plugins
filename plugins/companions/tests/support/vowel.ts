import type { Spectrum } from '../../src/speech/lip-sync.ts'

const SAMPLE_RATE = 48_000
const WINDOW = 2048

// What an analyser gives for a stretch of sound: Web Audio's Blackman window, then each bin in dB
function analysed(samples: Float32Array): Spectrum {
  const windowed = samples.map((sample, n) => {
    const turn = (2 * Math.PI * n) / WINDOW
    return sample * (0.42 - 0.5 * Math.cos(turn) + 0.08 * Math.cos(2 * turn))
  })
  const levels = new Float32Array(WINDOW / 2).fill(-200)
  // No voice cue lies above 4 kHz, and a plain transform of the rest would be slow
  for (let bin = 0; bin < (4000 * WINDOW) / SAMPLE_RATE; bin += 1) {
    let [real, imaginary] = [0, 0]
    for (const [n, sample] of windowed.entries()) {
      const turn = (2 * Math.PI * bin * n) / WINDOW
      real += sample * Math.cos(turn)
      imaginary += sample * Math.sin(turn)
    }
    levels[bin] = 20 * Math.log10(Math.max(Math.hypot(real, imaginary) / WINDOW, 1e-10))
  }
  return { samples, levels, sampleRate: SAMPLE_RATE }
}

// A resonance of the throat and mouth, as Klatt's synthesizer models one
function resonate(
  samples: Float32Array<ArrayBuffer>,
  frequency: number,
  bandwidth: number,
): Float32Array<ArrayBuffer> {
  const c = -Math.exp((-2 * Math.PI * bandwidth) / SAMPLE_RATE)
  const b = 2 * Math.sqrt(-c) * Math.cos((2 * Math.PI * frequency) / SAMPLE_RATE)
  let [last, beforeLast] = [0, 0]
  return samples.map((sample) => {
    const next = (1 - b - c) * sample + b * last + c * beforeLast
    beforeLast = last
    last = next
    return next
  })
}

/**
 * Sings a vowel: pulses of the voice, whose tone falls by 12 dB an octave, through its formants.
 * @param pitch - The voice's pitch, in Hz.
 * @param formants - The vowel's formants, in Hz, lowest first.
 * @param level - How loud it is, as the root mean square of its samples.
 * @returns The sound as an analyser gives it.
 */
export function vowel(pitch: number, formants: readonly number[], level = 0.1): Spectrum {
  const settling = SAMPLE_RATE / 10
  let sound = Float32Array.from({ length: settling + WINDOW }, (_, n) =>
    Math.floor((n * pitch) / SAMPLE_RATE) > Math.floor(((n - 1) * pitch) / SAMPLE_RATE) ? 1 : 0,
  )
  sound = resonate(sound, 0, 100)
  // The lips let high tones out better, which gives 6 dB an octave back
  sound = sound.map((sample, n) => sample - (sound[n - 1] ?? 0))
  for (const [index, formant] of formants.entries()) {
    sound = resonate(sound, formant, 60 + 40 * index)
  }
  const heard = sound.slice(settling)
  const loudness = Math.hypot(...heard) / Math.sqrt(WINDOW)
  return analysed(heard.map((sample) => (sample * level) / loudness))
}

/** An analyser's reading of no sound. */
export const silence: Spectrum = analysed(new Float32Array(WINDOW))
