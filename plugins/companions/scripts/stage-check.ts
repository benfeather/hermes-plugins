// The page's half of stage-check.sh: reads what the stage draws and holds, and drives its camera.
import type { Mesh, Object3D, Scene } from 'three'

const WIDTH = 160
const HEIGHT = 100
const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT })
const context = canvas.getContext('2d', { willReadFrequently: true })
if (!context) throw new Error('This browser has no 2D canvas.')
const nextFrame = window.requestAnimationFrame.bind(window)
let afterDraw: (() => void) | undefined
// A WebGPU canvas is readable only in the frame that drew it, so read it straight after each draw
window.requestAnimationFrame = (callback: FrameRequestCallback): number =>
  nextFrame((time) => {
    callback(time)
    afterDraw?.()
  })

// three.js announces each scene it makes to its developer tools, which stand in for here
const scenes: Scene[] = []
const isScene = (made: unknown): made is Scene =>
  typeof made === 'object' && made !== null && 'isScene' in made
const devtools = new EventTarget()
devtools.addEventListener('observe', (event) => {
  if (event instanceof CustomEvent && isScene(event.detail)) scenes.push(event.detail)
})
Object.assign(window, { __THREE_DEVTOOLS__: devtools })
const objects = (): Object3D[] => {
  const found: Object3D[] = []
  scenes.at(-1)?.traverse((object) => found.push(object))
  return found
}
const isMesh = (object: Object3D): object is Mesh => 'isMesh' in object

const stage = (): Element | null => document.querySelector('.companions-stage')
const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })

const read = (): Promise<Uint8Array> =>
  new Promise((resolve, reject) => {
    const give = (alpha: Uint8Array): void => {
      afterDraw = undefined
      resolve(alpha)
    }
    setTimeout(() => {
      reject(new Error('The stage drew nothing for a second.'))
    }, 1000)
    afterDraw = () => {
      const drawn = stage()?.querySelector('canvas')
      if (!drawn) return
      context.clearRect(0, 0, WIDTH, HEIGHT)
      context.drawImage(drawn, 0, 0, WIDTH, HEIGHT)
      const { data } = context.getImageData(0, 0, WIDTH, HEIGHT)
      give(Uint8Array.from({ length: WIDTH * HEIGHT }, (_, i) => data[i * 4 + 3] ?? 0))
    }
  })
const covered = (alpha: Uint8Array): number =>
  alpha.filter((value) => value > 0).length / alpha.length
const changed = (a: Uint8Array, b: Uint8Array): number =>
  a.filter((value, i) => Math.abs(value - (b[i] ?? 0)) > 32).length / a.length

const scrollStage = async (deltaY: number): Promise<number> => {
  for (let i = 0; i < 80; i += 1) {
    stage()?.dispatchEvent(new WheelEvent('wheel', { deltaY, cancelable: true }))
  }
  await wait(800)
  return covered(await read())
}

// The simulation places a spring's bone itself, so three-vrm turns off its automatic matrix
const isSpring = (object: Object3D): boolean => 'isBone' in object && !object.matrixAutoUpdate
const hair = (): number[] =>
  objects()
    .filter((object) => isSpring(object))
    .flatMap(({ quaternion }) => quaternion.toArray())

const springsOn = ({ children }: Object3D): number =>
  children.filter((child) => isSpring(child)).length

// Most of the hair's locks hang from the head, whatever its file calls it
const headBone = (): Object3D =>
  objects().reduce((most, each) => (springsOn(each) > springsOn(most) ? each : most))

const eyesShut = (): boolean =>
  objects().some(
    (object) =>
      isMesh(object) && object.morphTargetInfluences?.some((share) => share > 0.8) === true,
  )

const stageCheck = {
  // The most that any joint of the hair turned in half a second, in parts of a quaternion.
  hairMoved: async (): Promise<number> => {
    const before = hair()
    await wait(500)
    return Math.max(0, ...hair().flatMap((turn, i) => Math.abs(turn - (before[i] ?? 0))))
  },
  // Whether the eyes open and shut within the longest gap between two blinks.
  blinks: (): Promise<boolean> =>
    new Promise((resolve) => {
      const seen = new Set<boolean>()
      const end = (): void => {
        clearInterval(sampling)
        clearTimeout(limit)
        resolve(seen.size === 2)
      }
      const sampling = setInterval(() => {
        seen.add(eyesShut())
        if (seen.size === 2) end()
      }, 10)
      const limit = setTimeout(end, 9000)
    }),
  // The way the head faces, in radians about the vertical.
  heading: (): Promise<number> => {
    const { x, z } = headBone().getWorldDirection(headBone().position.clone())
    return Promise.resolve(Math.atan2(x, z))
  },
  drawn: async (): Promise<number> => covered(await read()),
  moved: async (): Promise<number> => {
    const before = await read()
    await wait(900)
    return changed(before, await read())
  },
  zoom: async (): Promise<Record<string, number>> => ({
    far: await scrollStage(100),
    farther: await scrollStage(100),
    near: await scrollStage(-100),
    nearer: await scrollStage(-100),
  }),
}
Object.assign(window, { stageCheck })
