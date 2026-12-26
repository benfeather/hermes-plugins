// The page's half of marker-check.sh: notes how strongly the avatar's face shows each emotion while a
// sentence is heard, what of the reply is ever on the page, and what Hermes sent and stored of it.
import type { Mesh, Object3D, Scene } from 'three'

type Json = Readonly<Record<string, unknown>>
type Weights = Readonly<Record<string, number>>

const isJson = (value: unknown): value is Json => typeof value === 'object' && value !== null
const isScene = (made: unknown): made is Scene => isJson(made) && 'isScene' in made
const isMesh = (object: Object3D): object is Mesh => 'isMesh' in object

// three.js announces each scene it makes to its developer tools, which stand in for here
let scene: Scene | undefined
const devtools = new EventTarget()
devtools.addEventListener('observe', (event) => {
  if (event instanceof CustomEvent && isScene(event.detail)) scene = event.detail
})
Object.assign(window, { __THREE_DEVTOOLS__: devtools })

// Where the default avatar's file keeps the shape of each emotion
const SHAPES = { relaxed: 0, sad: 1, angry: 2, happy: 3, surprised: 4 }
const faceNow = (): Weights => {
  const weights: Record<string, number> = {}
  scene?.traverse((object) => {
    if (!isMesh(object)) return
    for (const [name, index] of Object.entries(SHAPES)) {
      const weight = object.morphTargetInfluences?.[index] ?? 0
      weights[name] = Math.max(weights[name] ?? 0, Number(weight.toFixed(3)))
    }
  })
  return weights
}
// The emotion the face shows, or `neutral`. Two at once are both named
const shownIn = (weights: Weights): string => {
  const shown = Object.keys(weights).filter((name) => (weights[name] ?? 0) > 0.3)
  return shown.length === 0 ? 'neutral' : shown.join('+')
}

const textOf = (selector: string): string => document.querySelector(selector)?.textContent ?? ''

// Each sentence that was heard, with the face at its end, once the last sentence's emotion has gone
const sentences: { line: string; face: Weights }[] = []
const leaks = new Set<string>()
const watch = (): void => {
  requestAnimationFrame(watch)
  const line = textOf('.companions-subtitle')
  for (const text of [line, textOf('.companions-transcript')]) {
    if (/\[f|face:/u.test(text)) leaks.add(text.slice(-80))
  }
  const last = sentences.at(-1)
  if (line === '') return
  if (last?.line === line) last.face = faceNow()
  else sentences.push({ line, face: faceNow() })
}
requestAnimationFrame(watch)

// The gateway's socket is open already, so its messages are seen as the Webapp reads them
const pieces: string[] = []
const noted = new WeakSet<MessageEvent>()
const pieceOf = (message: unknown): unknown => {
  const params = isJson(message) ? message['params'] : undefined
  if (!isJson(params) || params['type'] !== 'message.delta') return undefined
  return isJson(params['payload']) ? params['payload']['text'] : undefined
}
const data = Object.getOwnPropertyDescriptor(MessageEvent.prototype, 'data')
Object.defineProperty(MessageEvent.prototype, 'data', {
  ...data,
  get(this: MessageEvent): unknown {
    const value: unknown = data?.get?.call(this)
    if (noted.has(this) || !String(value).includes('"message.delta"')) return value
    noted.add(this)
    const piece = pieceOf(JSON.parse(String(value)))
    if (typeof piece === 'string') pieces.push(piece)
    return value
  },
})

const getJson = async (path: string): Promise<Json> => {
  const body: unknown = await (await fetch(path, { credentials: 'same-origin' })).json()
  if (!isJson(body)) throw new TypeError(`Hermes sent no JSON object for ${path}.`)
  return body
}

const markerCheck = {
  reset: (): void => {
    sentences.length = 0
    pieces.length = 0
  },
  faces: () => sentences.map(({ line, face }) => [line, shownIn(face)]),
  weights: () => sentences,
  now: () => shownIn(faceNow()),
  // What was on the page with a marker, or a part of one, in it
  leaks: () => [...leaks],
  // The reply as it came from the gateway
  pieces: () => pieces,
  // What the agent said in the current session of a profile, as Hermes stored it
  stored: async (profile: string): Promise<readonly unknown[]> => {
    const current = await getJson(`/api/plugins/companions/current-sessions/${profile}`)
    const id = String(current['session_id'])
    const { messages } = await getJson(`/api/sessions/${id}/messages?profile=${profile}`)
    if (!Array.isArray(messages)) throw new TypeError('Hermes sent no messages.')
    return messages
      .filter((row: unknown): row is Json => isJson(row) && row['role'] === 'assistant')
      .map((row) => row['content'])
  },
}
Object.assign(window, { markerCheck })
