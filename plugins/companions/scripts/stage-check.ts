// The page's half of stage-check.sh: reads what the stage draws, and drives its camera.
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

const stageCheck = {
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
