// The page's half of voice-check.sh: measures the pitch of each sound the page plays, which tells one
// voice from another, and counts what the page asks the gateway to hand an agent.

const sounds: AudioBuffer[] = []
let handed = 0

const start = Reflect.get(AudioBufferSourceNode.prototype, 'start')
Object.defineProperty(AudioBufferSourceNode.prototype, 'start', {
  configurable: true,
  value(this: AudioBufferSourceNode, ...args: unknown[]): unknown {
    if (this.buffer !== null) sounds.push(this.buffer)
    return Reflect.apply(start, this, args)
  },
})

const sendFrame = Reflect.get(WebSocket.prototype, 'send')
Object.defineProperty(WebSocket.prototype, 'send', {
  configurable: true,
  value(this: WebSocket, ...args: unknown[]): unknown {
    if (/"(?:session\.create|prompt\.submit)"/u.test(String(args[0]))) handed += 1
    return Reflect.apply(sendFrame, this, args)
  },
})

const [LOWEST, HIGHEST] = [70, 450]
const VOICED = 0.8
const WINDOW_SECONDS = 0.04

const product = (one: Float32Array, other: Float32Array): number =>
  one.reduce((sum, sample, at) => sum + sample * (other[at] ?? 0), 0)

const likeness = (samples: Float32Array, lag: number): number => {
  const [before, after] = [samples.subarray(0, -lag), samples.subarray(lag)]
  return product(before, after) / (Math.hypot(...before) * Math.hypot(...after) || 1)
}

const isLoud = (samples: Float32Array): boolean =>
  Math.hypot(...samples) / Math.sqrt(samples.length) > 0.02

const pitchesOf = (samples: Float32Array, rate: number): readonly number[] => {
  const shortest = Math.ceil(rate / HIGHEST)
  const scores = Array.from({ length: Math.floor(rate / LOWEST) - shortest }, (_, index) =>
    likeness(samples, shortest + index),
  )
  const best = Math.max(...scores)
  if (best < VOICED) return []
  return [rate / (shortest + scores.findIndex((score) => score > 0.95 * best))]
}

const medianPitch = (sound: AudioBuffer): number => {
  const samples = sound.getChannelData(0).filter((_, index) => index % 4 === 0)
  const rate = sound.sampleRate / 4
  const size = Math.round(rate * WINDOW_SECONDS)
  const pitches = Array.from({ length: Math.floor(samples.length / size) }, (_, index) =>
    samples.subarray(index * size, (index + 1) * size),
  )
    .filter((window) => isLoud(window))
    .flatMap((window) => pitchesOf(window, rate))
    .toSorted((one, other) => one - other)
  return Math.round(pitches.at(Math.floor(pitches.length / 2)) ?? 0)
}

const voiceCheck = {
  reset: (): void => {
    sounds.length = 0
    handed = 0
  },
  heard: (): boolean => sounds.length > 0,
  pitch: (): number | null => {
    const first = sounds.at(0)
    return first === undefined ? null : medianPitch(first)
  },
  handed: (): number => handed,
}
Object.assign(window, { voiceCheck })
