import { VRMExpression } from '@pixiv/three-vrm'
import type { VRM } from '@pixiv/three-vrm'
import { expect, it } from 'vitest'

import { EMOTIONS } from '../src/speech/markers.ts'
import type { Emotion } from '../src/speech/markers.ts'
import type { Spectrum } from '../src/speech/lip-sync.ts'
import { createEmotions } from '../src/stage/face.ts'
import { createVitals } from '../src/stage/vitals.ts'
import { standingBody } from './support/body.ts'
import { vowel } from './support/vowel.ts'

const FRAME = 1 / 60

interface Acting {
  readonly vrm: VRM
  /** Moves the face on by some seconds, and gives what an expression showed at each frame. */
  readonly act: (seconds: number, emotion?: Emotion, heard?: Spectrum) => (name: string) => number[]
}

// A face whose model has some of the emotions, each of which stills the mouth and the eyelids
function acting(emotions: readonly Emotion[]): Acting {
  const { vrm } = standingBody('1')
  const manager = vrm.expressionManager!
  for (const name of emotions) {
    const expression = new VRMExpression(name)
    expression.overrideMouth = 'block'
    expression.overrideBlink = 'block'
    manager.registerExpression(expression)
  }
  // What the drawn face shows of an expression, after the others have had their say
  const shown = new Map<string, number>()
  for (const expression of manager.expressions) {
    expression.applyWeight = ({ multiplier = 1 } = {}) => {
      shown.set(expression.expressionName, expression.outputWeight * multiplier)
    }
  }
  const vitals = createVitals(vrm, () => 0.3)
  const move = createEmotions(vrm)
  return {
    vrm,
    act: (seconds, emotion, heard) => {
      const frames = Array.from({ length: Math.round(seconds / FRAME) }, () => {
        move(FRAME, emotion)
        vitals.update(FRAME, undefined, heard)
        return new Map(shown)
      })
      return (name) => frames.map((frame) => frame.get(name) ?? 0)
    },
  }
}

it.each(EMOTIONS)('shows %s alone, easing in, and back to neutral after it', (emotion) => {
  const { act } = acting(EMOTIONS)
  const during = act(1, emotion)
  expect(during(emotion)[0]).toBeLessThan(0.2)
  expect(during(emotion).at(-1)).toBeGreaterThan(0.5)
  const others = EMOTIONS.filter((other) => other !== emotion)
  expect(Math.max(...others.flatMap((other) => during(other)))).toBe(0)
  const after = act(2)
  expect(after(emotion)[0]).toBeGreaterThan(0.4)
  expect(after(emotion).at(-1)).toBeLessThan(0.01)
})

it('goes from one emotion to the next without a jump', () => {
  const { act } = acting(EMOTIONS)
  act(1, 'happy')
  const next = act(1, 'sad')
  const steps = next('sad').map((value, index) => Math.abs(value - (next('sad')[index - 1] ?? 0)))
  expect(Math.max(...steps)).toBeLessThan(0.2)
  expect(next('happy').at(-1)).toBeLessThan(0.05)
})

it('stays neutral for an emotion that the model does not have, or with no expressions at all', () => {
  const { act } = acting(['happy'])
  const during = act(1, 'surprised')
  expect(Math.max(...during('happy'), ...during('surprised'))).toBe(0)
  expect(() => {
    createEmotions({})(FRAME, 'happy')
  }).not.toThrow()
})

it.each(EMOTIONS)('still speaks and blinks under %s', (emotion) => {
  const heard = vowel(130, [730, 1090, 2440])
  const neutral = acting(EMOTIONS).act(8, undefined, heard)
  const during = acting(EMOTIONS).act(8, emotion, heard)
  expect(Math.max(...during('aa'))).toBeCloseTo(Math.max(...neutral('aa')), 5)
  expect(Math.max(...during('blink'))).toBeGreaterThan(0.9)
})
