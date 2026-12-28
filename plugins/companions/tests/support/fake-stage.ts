import type { Companion, State } from '../../src/companion.ts'
import type { Spectrum } from '../../src/speech/lip-sync.ts'
import type { Emotion } from '../../src/speech/markers.ts'
import type { CreateStage, Stage } from '../../src/stage/stage.ts'

/** A stage that draws nothing, and records what the page asked of it. */
export interface FakeStage {
  readonly createStage: CreateStage
  readonly shown: readonly Companion[]
  /** The states the page set, in order. */
  readonly states: readonly State[]
  /** The paths of the gestures the page played, in order. */
  readonly gestures: readonly string[]
  readonly live: () => number
  /** What the mouth is given to follow at this moment. */
  readonly heard: () => Spectrum | undefined
  /** The emotion the face is given to follow at this moment. */
  readonly emotion: () => Emotion | undefined
  /** Ends the load in hand, with an error if it failed. */
  readonly finish: (error?: Error) => void
}

/**
 * Creates a fake stage whose loads end when the test says so.
 * @returns The stage.
 */
export function fakeStage(): FakeStage {
  const shown: Companion[] = []
  const states: State[] = []
  const gestures: string[] = []
  let live = 0
  let voice: Parameters<Stage['followVoice']>[0] | undefined
  let feeling: Parameters<Stage['followEmotion']>[0] | undefined
  let finish: ((error?: Error) => void) | undefined
  return {
    shown,
    states,
    gestures,
    live: () => live,
    heard: () => voice?.(),
    emotion: () => feeling?.(),
    finish: (error) => {
      finish?.(error)
    },
    createStage: () => {
      live += 1
      return {
        show: (companion) => {
          shown.push(companion)
          const { promise, resolve, reject } = Promise.withResolvers<void>()
          finish = (error) => {
            if (error === undefined) resolve()
            else reject(error)
          }
          return promise
        },
        setState: (state) => {
          states.push(state)
        },
        playGesture: (clip) => {
          gestures.push(clip)
          return Promise.resolve()
        },
        followVoice: (heard) => {
          voice = heard
        },
        followEmotion: (emotion) => {
          feeling = emotion
        },
        dispose: () => {
          live -= 1
        },
      }
    },
  }
}
