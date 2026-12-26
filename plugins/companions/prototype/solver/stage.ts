// Copied from src/stage/stage.ts, which loads its avatar itself. Changed: it draws whichever avatar the
// page hands it, and times each frame.
import { DirectionalLight, Scene, Timer } from 'three'
import type { Vector3 } from 'three'
import { WebGPURenderer } from 'three/webgpu'

import type { Body } from '../../src/stage/framing.ts'
import { createOrbitCamera } from '../../src/stage/orbit-camera.ts'
import type { Avatar } from './avatar.ts'

/** What one drawn frame took, in milliseconds. */
export interface Frame {
  /** From the last frame's start to this one's, held to the display's rate. */
  readonly interval: number
  /** All the page's own work in the frame. */
  readonly cpu: number
  readonly motion: number
  /** The GPU's work, where it can be timed. */
  readonly gpu: number
  /** Seconds of clip played, over seconds passed. */
  readonly played: number
}

/** The page's 3D view. */
export interface Stage {
  readonly watcher: Vector3
  readonly backend: string
  readonly show: (avatar: Avatar) => void
  readonly frame: (body: Body) => void
}

// The plugin's own cap. Below 20 frames a second the clip runs slower than real time, and the readout says so
const LONGEST_STEP = 0.05

/** Creates the view, filling an element, and calls back after each frame. */
export async function createStage(container: HTMLElement, onFrame: (frame: Frame) => void): Promise<Stage> {
  const renderer = new WebGPURenderer({ antialias: true, alpha: true, trackTimestamp: true })
  renderer.setPixelRatio(window.devicePixelRatio)
  container.append(renderer.domElement)
  await renderer.init()
  const orbit = createOrbitCamera(container)
  const light = new DirectionalLight(0xff_ff_ff, Math.PI)
  light.position.set(1, 1, 1)
  const scene = new Scene().add(light)
  const timer = new Timer()
  timer.connect(document)
  const fill = (): void => {
    renderer.setSize(container.clientWidth, container.clientHeight)
    orbit.setAspect(container.clientWidth / container.clientHeight)
  }
  new ResizeObserver(fill).observe(container)
  fill()
  let shown: Avatar | undefined
  let gpu = 0
  let last = performance.now()

  await renderer.setAnimationLoop((time: number) => {
    const start = performance.now()
    timer.update(time)
    const passed = timer.getDelta()
    const delta = Math.min(passed, LONGEST_STEP)
    shown?.update(delta, orbit.camera.position)
    orbit.update()
    renderer.render(scene, orbit.camera)
    const cpu = performance.now() - start
    void renderer.resolveTimestampsAsync('render').then((spent) => {
      if (typeof spent === 'number') gpu = spent
    })
    onFrame({ interval: start - last, cpu, motion: shown?.spent.motion ?? 0, gpu, played: passed > 0 ? delta / passed : 1 })
    last = start
  })

  return {
    watcher: orbit.camera.position,
    backend: 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL 2',
    show: (avatar) => {
      shown?.vrm.scene.removeFromParent()
      shown = avatar
      scene.add(avatar.vrm.scene)
    },
    frame: orbit.frame,
  }
}
