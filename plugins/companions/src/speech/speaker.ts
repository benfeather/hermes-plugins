import type { Spectrum } from './lip-sync.ts'
import type { Emotion, Manner } from './markers.ts'

/** Plays a sound from its start, said in a manner, and resolves when it has ended or was stopped. */
export type Sound = (manner?: Manner) => Promise<void>

/** Hears the names of the gestures marked in a sentence, in order, as it starts to sound. */
export type GestureListener = (gestures: readonly string[]) => void

/** Plays sounds, one at a time. */
export interface Speaker {
  /** Asks the browser to allow sound. It does so for a page the user has clicked or typed in. */
  readonly unlock: () => void
  /** Reads an audio file, in any format the browser knows, into a sound to play. */
  readonly load: (file: ArrayBuffer) => Promise<Sound>
  /** Stops the sound at once. */
  readonly stop: () => void
  /** What is heard at this moment, or undefined while nothing plays. */
  readonly heard: () => Spectrum | undefined
  /** The emotion of what is heard at this moment, or undefined for none. */
  readonly emotion: () => Emotion | undefined
  /** Tells a listener of each sentence with gestures, until the function it returns is called. */
  readonly followGestures: (listener: GestureListener) => () => void
}

// Long enough to tell formants 23 Hz apart at 48 kHz
const WINDOW = 2048

interface Graph {
  readonly context: AudioContext
  readonly analyser: AnalyserNode
  /** Holds back what is analysed for as long as the device takes to sound it. */
  readonly delay: DelayNode
}

function createGraph(): Graph {
  const context = new AudioContext()
  const delay = context.createDelay()
  // The lip sync does its own smoothing
  const analyser = new AnalyserNode(context, { fftSize: WINDOW, smoothingTimeConstant: 0 })
  delay.connect(analyser)
  return { context, analyser, delay }
}

// Seconds until what is played is heard. It changes with the device, and Safari does not tell
function latencyOf(context: AudioContext): number {
  return Math.min(context.outputLatency || 0, 1)
}

/**
 * Creates a speaker on the browser's sound output, which it opens on first use.
 * @returns The speaker.
 */
export function createSpeaker(): Speaker {
  let opened: Graph | undefined
  let playing: AudioBufferSourceNode | undefined
  let felt: Emotion | undefined
  const listeners = new Set<GestureListener>()
  const samples = new Float32Array(WINDOW)
  const levels = new Float32Array(WINDOW / 2)
  const graph = (): Graph => {
    opened ??= createGraph()
    return opened
  }

  const play = async (buffer: AudioBuffer, manner?: Manner): Promise<void> => {
    const { context, delay } = graph()
    if (context.state !== 'running') {
      throw new Error('The browser blocks sound until you click or type in the page.')
    }
    delay.delayTime.value = latencyOf(context)
    const source = new AudioBufferSourceNode(context, { buffer })
    source.connect(context.destination)
    source.connect(delay)
    playing = source
    felt = manner?.emotion
    const { promise, resolve } = Promise.withResolvers<void>()
    source.addEventListener('ended', () => {
      if (playing === source) playing = undefined
      resolve()
    })
    source.start()
    if (manner !== undefined && manner.gestures.length > 0)
      for (const listener of listeners) listener(manner.gestures)
    await promise
  }

  return {
    unlock: () => {
      void graph().context.resume()
    },
    load: async (file) => {
      const buffer = await graph().context.decodeAudioData(file)
      return (manner) => play(buffer, manner)
    },
    stop: () => {
      playing?.stop()
      playing = undefined
    },
    heard: () => {
      if (opened === undefined || playing === undefined) return undefined
      opened.analyser.getFloatTimeDomainData(samples)
      opened.analyser.getFloatFrequencyData(levels)
      return { samples, levels, sampleRate: opened.context.sampleRate }
    },
    emotion: () => (playing === undefined ? undefined : felt),
    followGestures: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
