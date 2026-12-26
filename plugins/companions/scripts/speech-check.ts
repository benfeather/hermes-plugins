// The page's half of first-audio.sh and speech-check.sh: notes when a message is sent, when sounds start
// and stop, when the reply is complete, and how the avatar's mouth moves with what is heard.
import type { Mesh, Object3D, Scene } from 'three'

interface Frame {
  /** The loudness the lip sync was given, as the root mean square of its samples. */
  readonly loudness: number
  /** How far the mouth's widest shape is, from 0 to 1. */
  readonly mouth: number
}

const isScene = (made: unknown): made is Scene =>
  typeof made === 'object' && made !== null && 'isScene' in made
const isMesh = (object: Object3D): object is Mesh => 'isMesh' in object

// three.js announces each scene it makes to its developer tools, which stand in for here
const scenes: Scene[] = []
const devtools = new EventTarget()
devtools.addEventListener('observe', (event) => {
  if (event instanceof CustomEvent && isScene(event.detail)) scenes.push(event.detail)
})
Object.assign(window, { __THREE_DEVTOOLS__: devtools })

// Where the default avatar's file keeps the shapes of its five vowels, one after another
const [FIRST_VOWEL, LAST_VOWEL] = [23, 27]
const mouthNow = (): number => {
  let widest = 0
  scenes.at(-1)?.traverse((object) => {
    if (!isMesh(object)) return
    const vowels = object.morphTargetInfluences?.slice(FIRST_VOWEL, LAST_VOWEL + 1) ?? []
    widest = Math.max(widest, ...vowels)
  })
  return widest
}

const page = (): HTMLElement | null => document.querySelector('.companions')
const subtitle = (): string => document.querySelector('.companions-subtitle')?.textContent ?? ''

let sent = 0
let completed: number | undefined
let playing = 0
const starts: number[] = []
const stops: number[] = []
const lines: string[] = []
// When the avatar was talking in silence, or silent while a sound played, for some frames
const mismatches: string[] = []
const frames: Frame[] = []

const reset = (): void => {
  sent = performance.now()
  completed = undefined
  for (const list of [starts, stops, lines, mismatches, frames]) list.length = 0
}

// Runs a note after each call of a method that every object of a kind shares
const noteCalls = <Kind extends object>(
  kind: Kind,
  method: string & keyof Kind,
  note: (on: Kind, args: readonly unknown[]) => void,
): void => {
  const original: unknown = Reflect.get(kind, method)
  if (typeof original !== 'function') throw new TypeError(`There is no ${method} to note.`)
  Object.defineProperty(kind, method, {
    configurable: true,
    value(this: Kind, ...args: unknown[]): unknown {
      const result: unknown = Reflect.apply(original, this, args)
      note(this, args)
      return result
    },
  })
}
noteCalls(AudioBufferSourceNode.prototype, 'start', (source) => {
  starts.push(performance.now())
  playing += 1
  source.addEventListener('ended', () => {
    playing -= 1
  })
})
noteCalls(AudioBufferSourceNode.prototype, 'stop', () => {
  stops.push(performance.now())
})
let loudness = 0
noteCalls(AnalyserNode.prototype, 'getFloatTimeDomainData', (_, [samples]) => {
  if (samples instanceof Float32Array) loudness = Math.hypot(...samples) / Math.sqrt(samples.length)
})

// The gateway's socket is open already, so its messages are seen as the Webapp reads them
const data = Object.getOwnPropertyDescriptor(MessageEvent.prototype, 'data')
Object.defineProperty(MessageEvent.prototype, 'data', {
  ...data,
  get(this: MessageEvent): unknown {
    const value: unknown = data?.get?.call(this)
    if (String(value).includes('"message.complete"')) completed ??= performance.now()
    return value
  },
})

const noteLine = (): void => {
  const line = subtitle()
  if (line !== '' && line !== lines.at(-1)) lines.push(line)
}
let wrong = 0
const noteState = (): void => {
  const talking = page()?.dataset['state'] === 'talking'
  wrong = talking === playing > 0 ? 0 : wrong + 1
  if (wrong === 6) mismatches.push(`talking is ${talking}: ${subtitle()}`)
}
const watch = (): void => {
  requestAnimationFrame(watch)
  noteLine()
  noteState()
  frames.push({ loudness: playing > 0 ? loudness : 0, mouth: mouthNow() })
}
requestAnimationFrame(watch)
// Heard before the page's own listener, which stops the sound in the same event
document.addEventListener(
  'keydown',
  ({ key }) => {
    if (key === 'Enter') reset()
  },
  { capture: true },
)

const since = (time: number | undefined): number | null =>
  time === undefined ? null : Math.round(time - sent)
const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length

// The mouth's mean opening over the frames whose loudness is in some range
const opening = (within: (loudness: number) => boolean): number =>
  mean(frames.filter((frame) => within(frame.loudness)).map(({ mouth }) => mouth))

const speechCheck = {
  // Milliseconds from the last Enter to its first sound, and to the end of its reply
  times: () => ({ firstAudio: since(starts[0]), complete: since(completed) }),
  // Milliseconds from the last Enter to when it cut off the sound before it
  silenced: () => since(stops[0]),
  playing: () => playing > 0,
  lines: () => lines,
  mismatches: () => mismatches,
  mouth: () => ({
    loud: opening((level) => level > 0.05),
    quiet: opening((level) => level < 0.002),
    now: mouthNow(),
  }),
}
Object.assign(window, { speechCheck })
