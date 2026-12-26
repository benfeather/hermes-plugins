// PROTOTYPE, never merged. Two variants of secondary motion on one stage, switched by `?variant=`:
// do side-linked bones read better than the plugin's tuned springs, in calm motion?
import { breeze } from '../../src/stage/wind.ts'
import { loadAvatar } from './avatar.ts'
import type { Avatar } from './avatar.ts'
import { createStage } from './stage.ts'
import type { Frame } from './stage.ts'
import type { Air } from './variants/motion.ts'
import { sideLinkedCloth } from './variants/side-linked-cloth.ts'
import { tunedSprings } from './variants/tuned-springs.ts'

const VARIANTS = {
  A: { name: 'tuned springs', create: tunedSprings },
  B: { name: 'side-linked bone cloth', create: sideLinkedCloth },
} as const
type Variant = keyof typeof VARIANTS
const KEYS = Object.keys(VARIANTS) as Variant[]

const byId = <Kind extends HTMLElement>(id: string): Kind => document.getElementById(id) as Kind
const [modelPicker, clipPicker] = [byId<HTMLSelectElement>('model'), byId<HTMLSelectElement>('clip')]
const windSlider = byId<HTMLInputElement>('wind')
const readout = byId('readout')

const params = new URLSearchParams(window.location.search)
const files = (await (await fetch('/files')).json()) as { models: string[]; clips: string[] }
const pick = (key: string, among: readonly string[], fallback: string): string => {
  const asked = params.get(key) ?? ''
  return among.includes(asked) ? asked : fallback
}
const state = {
  variant: pick('variant', KEYS, 'A') as Variant,
  model: pick('model', files.models, 'nanase-noir-figure.vrm'),
  clip: pick('clip', files.clips, 'idle.vrma'),
}
const air: Air = {
  time: 0,
  strength: Number(params.get('wind') ?? 1),
  // Each variant's own clock is ignored for the page's, so both feel the same gust
  wind: (_, place) => breeze(air.time, place).multiplyScalar(air.strength),
}

const get = async (path: string): Promise<ArrayBuffer> => (await fetch(path)).arrayBuffer()
const clips = new Map(await Promise.all(files.clips.map(async (name) => [name, await get(`/clips/${name}`)] as const)))

let avatars: Partial<Record<Variant, Avatar>> = {}
let frames: Frame[] = []
let problem = ''

const mean = (of: (frame: Frame) => number): number =>
  frames.reduce((sum, frame) => sum + of(frame), 0) / Math.max(1, frames.length)
const worst = (of: (frame: Frame) => number): number =>
  frames.map(of).toSorted((a, b) => a - b)[Math.floor(frames.length * 0.95)] ?? 0

function report(): Record<string, unknown> {
  const counts = avatars[state.variant]?.counts
  return {
    ...state,
    ...counts,
    wind: air.strength,
    frames: frames.length,
    interval: mean(({ interval }) => interval),
    cpu: mean(({ cpu }) => cpu),
    cpu95: worst(({ cpu }) => cpu),
    motion: mean(({ motion }) => motion),
    gpu: mean(({ gpu }) => gpu),
    speed: mean(({ played }) => played),
  }
}

function describe(): void {
  const counts = avatars[state.variant]?.counts
  const interval = mean((frame) => frame.interval)
  const ms = (of: (frame: Frame) => number): string => `${mean(of).toFixed(2)} ms`
  readout.textContent = [
    problem || `${state.variant}: ${VARIANTS[state.variant].name}`,
    `model   ${state.model}`,
    `clip    ${state.clip} at ×${mean(({ played }) => played).toFixed(2)} speed`,
    counts ? `chains  ${counts.chains}` : 'loading…',
    counts ? `links   ${counts.along + counts.across} (${counts.along} along, ${counts.across} side to side)` : '',
    counts ? `        ${counts.groups}` : '',
    frames.length > 0 ? `frame   ${interval.toFixed(2)} ms (${(1000 / interval).toFixed(0)} a second, ${stage.backend})` : 'frame   measuring…',
    `work    ${ms(({ cpu }) => cpu)} CPU, of it ${ms(({ motion }) => motion)} hair and cloth · ${ms(({ gpu }) => gpu)} GPU`,
  ].join('\n')
}

const stage = await createStage(byId('stage'), (frame) => {
  frames.push(frame)
  if (frames.length > 120) frames.shift()
  if (frames.length % 20 === 0) describe()
})
setInterval(() => {
  describe()
}, 250)

function remember(): void {
  const query = new URLSearchParams({ ...state, wind: String(air.strength) })
  window.history.replaceState(null, '', `?${query}`)
  byId('variant').textContent = `${state.variant} (${VARIANTS[state.variant].name})`
  byId('wind-value').textContent = `×${air.strength.toFixed(2)}`
  modelPicker.value = state.model
  clipPicker.value = state.clip
  windSlider.value = String(air.strength)
}

function present(): void {
  const avatar = avatars[state.variant]
  if (!avatar) return
  avatar.play(state.clip)
  avatar.settleTo(Math.max(air.time, 3), stage.watcher)
  stage.show(avatar)
  frames = []
  remember()
  describe()
}

let turn = 0
async function load(): Promise<void> {
  turn += 1
  const mine = turn
  remember()
  readout.textContent = `loading ${state.model}…`
  const file = await get(`/models/${state.model}`)
  const made: Partial<Record<Variant, Avatar>> = {}
  // A copy each: both variants write the same bones, and change the springs they start from
  for (const key of KEYS) made[key] = await loadAvatar(file.slice(0), clips, air, VARIANTS[key].create)
  if (mine !== turn) {
    for (const avatar of Object.values(made)) avatar.dispose()
    return
  }
  for (const avatar of Object.values(avatars)) avatar.dispose()
  avatars = made
  const [first] = Object.values(made)
  const skirted = made.B?.counts.groups.includes('skirt rings [') && !made.B.counts.groups.includes('skirt rings []')
  // Down to the calves when there is a skirt to see, clear of the bar
  if (first) stage.frame(skirted ? { ...first.body, thighs: first.body.thighs * 0.35 } : first.body)
  present()
}

function flip(by: number): void {
  state.variant = KEYS[(KEYS.indexOf(state.variant) + by + KEYS.length) % KEYS.length] ?? 'A'
  present()
}

const guard = (work: Promise<void>): void => {
  work.catch((error: unknown) => {
    problem = `FAILED: ${String(error)}`
    describe()
    console.error(error)
  })
}
modelPicker.append(...files.models.map((name) => new Option(name.replace('.vrm', ''), name)))
clipPicker.append(...files.clips.map((name) => new Option(name.replace('.vrma', ''), name)))
modelPicker.addEventListener('change', () => {
  state.model = modelPicker.value
  modelPicker.blur()
  guard(load())
})
clipPicker.addEventListener('change', () => {
  state.clip = clipPicker.value
  clipPicker.blur()
  avatars[state.variant]?.play(state.clip)
  remember()
})
windSlider.addEventListener('input', () => {
  air.strength = Number(windSlider.value)
  remember()
})
// Or the arrow keys would go on moving the slider, not the variant
windSlider.addEventListener('change', () => windSlider.blur())
byId('previous').addEventListener('click', () => flip(-1))
byId('next').addEventListener('click', () => flip(1))
window.addEventListener('keydown', (event) => {
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return
  if (event.key === 'ArrowLeft') flip(-1)
  if (event.key === 'ArrowRight') flip(1)
})
// For checks from outside the page
Object.assign(window, { solver: { state, air, report, flip, avatars: () => avatars, frames: () => frames } })
guard(load())
