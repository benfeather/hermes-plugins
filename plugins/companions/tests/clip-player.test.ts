import { AnimationClip, NumberKeyframeTrack, Object3D } from 'three'
import { expect, it, vi } from 'vitest'

import type { State } from '../src/companion.ts'
import { createClipPlayer, loadClips } from '../src/stage/clip-player.ts'

// A one-second clip that raises its object from a height to one metre above it
function rising(from: number): AnimationClip {
  return new AnimationClip(`from ${from}`, 1, [
    new NumberKeyframeTrack('.position[y]', [0, 1], [from, from + 1]),
  ])
}

function standing(): {
  readonly body: Object3D
  readonly play: (state: State, seconds: number) => number
} {
  const body = new Object3D()
  const still = rising(0)
  const clips = { idle: still, listening: still, thinking: rising(10), talking: rising(20) }
  const player = createClipPlayer(body, clips)
  return {
    body,
    play: (state, seconds) => {
      player.setState(state)
      for (let step = 0; step < seconds * 100; step += 1) player.update(0.01)
      return body.position.y
    },
  }
}

it('starts idle, and loops the clip', () => {
  const { play } = standing()
  expect(play('idle', 0.25)).toBeCloseTo(0.25)
  expect(play('idle', 1)).toBeCloseTo(0.25)
})

it('fades to the clip of a new state, and back', () => {
  const { play } = standing()
  const fading = play('talking', 0.1)
  expect(fading).toBeGreaterThan(1)
  expect(fading).toBeLessThan(20)
  expect(play('talking', 2)).toBeGreaterThanOrEqual(20)
  expect(play('idle', 2)).toBeLessThanOrEqual(1)
})

it('carries on without a restart between states that share a clip', () => {
  const { play } = standing()
  play('idle', 0.5)
  expect(play('listening', 0.25)).toBeCloseTo(0.75)
})

it('loads a clip once for all the states that name it', async () => {
  const load = vi.fn<(path: string) => Promise<AnimationClip>>(() => Promise.resolve(rising(0)))
  const clips = await loadClips(
    { idle: '/a', listening: '/a', thinking: '/b', talking: '/c' },
    load,
  )
  expect(clips.listening).toBe(clips.idle)
  expect(clips.thinking).not.toBe(clips.idle)
  expect(load.mock.calls.map(([path]) => path).toSorted()).toStrictEqual(['/a', '/b', '/c'])
})
