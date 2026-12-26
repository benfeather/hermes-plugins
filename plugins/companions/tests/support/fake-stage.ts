import type { Companion, State } from '../../src/companion.ts'
import type { CreateStage } from '../../src/stage/stage.ts'

/** A stage that draws nothing, and records what the page asked of it. */
export interface FakeStage {
  readonly createStage: CreateStage
  readonly shown: readonly Companion[]
  /** The states the page set, in order. */
  readonly states: readonly State[]
  readonly live: () => number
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
  let live = 0
  let finish: ((error?: Error) => void) | undefined
  return {
    shown,
    states,
    live: () => live,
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
        dispose: () => {
          live -= 1
        },
      }
    },
  }
}
