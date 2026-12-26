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

// The range of a speaking voice, in Hz, and how alike two of its periods are
const [LOWEST, HIGHEST] = [70, 450]
const VOICED = 0.8
const WINDOW_SECONDS = 0.04

const likeness = (samples: Float32Array, lag: number): number => {
  let [product, before, after] = [0, 0, 0]
  for (let at = 0; at + lag < samples.length; at += 1) {
    const here = samples[at] ?? 0
    const there = samples[at + lag] ?? 0
    product += here * there
    before += here * here
    after += there * there
  }
  return product / Math.sqrt(before * after || 1)
}

// The pitch of one window, by the shortest shift that lays it over itself. Undefined in silence and
// in sounds with no pitch, such as an S
const pitchOf = (samples: Float32Array, rate: number): number | undefined => {
  if (Math.hypot(...samples) / Math.sqrt(samples.length) < 0.02) return undefined
  const lags = Array.from(
    { length: Math.floor(rate / LOWEST) - Math.ceil(rate / HIGHEST) },
    (_, index) => Math.ceil(rate / HIGHEST) + index,
  )
  const scores = lags.map((lag) => likeness(samples, lag))
  const best = Math.max(...scores)
  if (best < VOICED) return undefined
  const lag = lags.at(scores.findIndex((score) => score > 0.95 * best))
  return lag === undefined ? undefined : rate / lag
}

const medianPitch = (sound: AudioBuffer): number | null => {
  // Every fourth sample keeps a voice's pitch, and is quick to compare
  const samples = sound.getChannelData(0).filter((_, index) => index % 4 === 0)
  const rate = sound.sampleRate / 4
  const size = Math.round(rate * WINDOW_SECONDS)
  const pitches: number[] = []
  for (let from = 0; from + size <= samples.length; from += size) {
    const pitch = pitchOf(samples.subarray(from, from + size), rate)
    if (pitch !== undefined) pitches.push(pitch)
  }
  const middle = pitches.toSorted((one, other) => one - other).at(Math.floor(pitches.length / 2))
  return middle === undefined ? null : Math.round(middle)
}

const voiceCheck = {
  reset: (): void => {
    sounds.length = 0
    handed = 0
  },
  heard: (): boolean => sounds.length > 0,
  // The median pitch of the first sound since the last reset, in Hz
  pitch: (): number | null => {
    const first = sounds.at(0)
    return first === undefined ? null : medianPitch(first)
  },
  // How many sessions and messages the page has handed the gateway since the last reset
  handed: (): number => handed,
}
Object.assign(window, { voiceCheck })
