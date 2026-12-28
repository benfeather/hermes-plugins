import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { createSpeaker } from '../src/speech/speaker.ts'

const FILE = new ArrayBuffer(8)

// The parts of Web Audio a speaker uses, called with `new`. A sound ends when something stops it
const connect = (): void => {}
function fakeContext(): object {
  const context = {
    state: 'suspended',
    sampleRate: 48_000,
    outputLatency: 0.02,
    destination: {},
    resume: () => {
      context.state = 'running'
      return Promise.resolve()
    },
    createDelay: () => ({ connect, delayTime: { value: 0 } }),
    decodeAudioData: (file: ArrayBuffer) => Promise.resolve(file),
  }
  return context
}
function fakeAnalyser(): object {
  return { getFloatTimeDomainData: connect, getFloatFrequencyData: connect }
}
const stops: (() => void)[] = []
const sounding = new Set<object>()
function fakeSource(): object {
  const source = new EventTarget()
  const start = (): void => {
    sounding.add(source)
  }
  const stop = (): void => {
    sounding.delete(source)
    source.dispatchEvent(new Event('ended'))
  }
  stops.push(stop)
  return Object.assign(source, { connect, start, stop })
}

beforeEach(() => {
  stops.length = 0
  sounding.clear()
  vi.stubGlobal('AudioContext', fakeContext)
  vi.stubGlobal('AnalyserNode', fakeAnalyser)
  vi.stubGlobal('AudioBufferSourceNode', fakeSource)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

it('refuses to play until the browser allows sound, and says what to do', async () => {
  const speaker = createSpeaker()
  const play = await speaker.load(FILE)
  await expect(play()).rejects.toThrow(/click or type/u)
  expect(speaker.heard()).toBeUndefined()
})

it('gives what is heard while a sound plays, and nothing once it stops', async () => {
  const speaker = createSpeaker()
  speaker.unlock()
  const ended = (await speaker.load(FILE))()
  expect(speaker.heard()).toMatchObject({ sampleRate: 48_000 })
  speaker.stop()
  expect(speaker.heard()).toBeUndefined()
  await expect(ended).resolves.toBeUndefined()
})

it('tells of the gestures of a sentence once it sounds, to those that still listen', async () => {
  const speaker = createSpeaker()
  const heard: (readonly string[])[] = []
  const leave = speaker.followGestures((gestures) => {
    heard.push(gestures)
  })
  const play = await speaker.load(FILE)
  const manner = { emotion: undefined, gestures: ['nod'] }
  await expect(play(manner)).rejects.toThrow(/click or type/u)
  expect(heard).toStrictEqual([])
  speaker.unlock()
  void play(manner)
  void play({ emotion: 'happy', gestures: [] })
  expect(heard).toStrictEqual([['nod']])
  leave()
  void play(manner)
  expect(heard).toHaveLength(1)
})

it('still hears a sound that started before the one it replaced had ended', async () => {
  const speaker = createSpeaker()
  speaker.unlock()
  void (await speaker.load(FILE))()
  void (await speaker.load(FILE))()
  stops[0]!()
  expect(speaker.heard()).toBeDefined()
})

it('stops the sound that plays when another one starts', async () => {
  const speaker = createSpeaker()
  speaker.unlock()
  const first = (await speaker.load(FILE))()
  void (await speaker.load(FILE))({ emotion: 'happy', gestures: [] })
  expect(sounding.size).toBe(1)
  await expect(first).resolves.toBeUndefined()
  expect(speaker.emotion()).toBe('happy')
})
