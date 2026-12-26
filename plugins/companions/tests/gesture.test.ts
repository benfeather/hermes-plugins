import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { VRM, VRMExpression, VRMExpressionManager } from '@pixiv/three-vrm'
import { Quaternion } from 'three'
import type { AnimationClip } from 'three'
import { beforeAll, expect, it } from 'vitest'

import { clipLoader } from '../src/stage/clip-files.ts'
import { createClipPlayer } from '../src/stage/clip-player.ts'
import type { ClipPlayer } from '../src/stage/clip-player.ts'
import { createLoader } from '../src/stage/vrm-files.ts'
import { madeUpBody } from './support/made-up-body.ts'
import { bowWithSmile } from './support/made-up-clip.ts'

const FRAME = 1 / 60
// The most the head may turn in a frame, in radians. A cut from the bow to the idle pose is a whole one.
const MOST_TURN = 0.1
const CLIPS = path.join(import.meta.dirname, '../dashboard/defaults/clips')
const files = new Map<string, ArrayBuffer>()

beforeAll(async () => {
  for (const name of ['idle', 'talking', 'yes'])
    // oxlint-disable-next-line eslint/no-await-in-loop -- three small files
    files.set(name, new Uint8Array(await readFile(path.join(CLIPS, `${name}.vrma`))).buffer)
  files.set('bow', bowWithSmile())
})

interface Standing {
  readonly player: ClipPlayer
  readonly load: (name: string) => Promise<AnimationClip>
  readonly head: () => Quaternion
  readonly hips: () => number
  readonly smile: VRMExpression
}

async function standing(): Promise<Standing> {
  const { scene, humanoid, meta } = madeUpBody(0.1)
  const smile = new VRMExpression('happy')
  const expressionManager = new VRMExpressionManager()
  expressionManager.registerExpression(smile)
  scene.add(smile)
  const vrm = new VRM({ scene, humanoid, meta, expressionManager })
  const load = clipLoader(vrm, createLoader(), (name) => Promise.resolve(files.get(name)!))
  const [idle, talking] = await Promise.all([load('idle'), load('talking')])
  const player = createClipPlayer(scene, { idle, listening: idle, thinking: idle, talking })
  // Out of the rest pose, as an avatar on the stage is
  player.update(FRAME)
  return {
    player,
    load,
    head: () => humanoid.getNormalizedBoneNode('head')!.quaternion.clone(),
    hips: () => humanoid.getNormalizedBoneNode('hips')!.position.y,
    smile,
  }
}

// The bow ends far from the idle pose, so its way back is all fade
it.each(['yes', 'bow'])('plays %s once, and is back on its clip without a jump', async (name) => {
  const [body, still] = await Promise.all([standing(), standing()])
  const gesture = await body.load(name)
  const turns: number[] = []
  const apart: number[] = []
  let before = body.head()
  body.player.playGesture(gesture)
  for (let time = 0; time < gesture.duration * 2 + 2; time += FRAME) {
    body.player.update(FRAME)
    still.player.update(FRAME)
    turns.push(body.head().angleTo(before))
    apart.push(body.head().angleTo(still.head()))
    before = body.head()
  }
  const over = Math.ceil((gesture.duration + 0.1) / FRAME)
  expect(Math.max(...apart.slice(0, over))).toBeGreaterThan(0.15)
  // Afterwards it is where it would be without the gesture, and it got there in small turns
  expect(Math.max(...apart.slice(over))).toBeLessThan(1e-3)
  expect(Math.max(...turns)).toBeLessThan(MOST_TURN)
})

it('comes back to the state set while the gesture played', async () => {
  const [body, talking] = await Promise.all([standing(), standing()])
  const nod = await body.load('yes')
  body.player.playGesture(nod)
  for (let time = 0; time < nod.duration + 1; time += FRAME) {
    if (time > 0.5) {
      body.player.setState('talking')
      talking.player.setState('talking')
    }
    body.player.update(FRAME)
    talking.player.update(FRAME)
  }
  expect(body.head().angleTo(talking.head())).toBeLessThan(1e-3)
})

it('takes no jump when gestures and states change in quick succession', async () => {
  const body = await standing()
  const bow = await body.load('bow')
  let before = body.head()
  const states = ['talking', 'idle'] as const
  for (let frame = 0; frame < 400; frame += 1) {
    if (frame % 7 === 0) body.player.setState(states[(frame / 7) % 2]!)
    if (frame % 25 === 0) body.player.playGesture(bow)
    body.player.update(FRAME)
    expect(body.head().angleTo(before)).toBeLessThan(MOST_TURN)
    before = body.head()
  }
})

it('moves the bones of a clip and leaves its face out', async () => {
  const body = await standing()
  const bow = await body.load('bow')
  body.smile.weight = 0.4
  body.player.playGesture(bow)
  const height = body.hips()
  let most = 0
  for (let time = 0; time < 1; time += FRAME) {
    body.player.update(FRAME)
    most = Math.max(most, body.head().angleTo(new Quaternion()))
    expect(body.smile.weight).toBe(0.4)
  }
  expect(most).toBeGreaterThan(0.3)
  // A bone the gesture does not move stays with the state's clip, not in its rest pose
  expect(Math.abs(body.hips() - height)).toBeLessThan(0.05)
})
