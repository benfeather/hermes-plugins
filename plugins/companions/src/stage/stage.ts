import { DirectionalLight, Scene, Timer } from 'three'
import { WebGPURenderer } from 'three/webgpu'

import type { LoadFile } from '../backend.ts'
import type { Companion, State } from '../companion.ts'
import type { Spectrum } from '../speech/lip-sync.ts'
import { loadAvatar } from './avatar.ts'
import type { Avatar } from './avatar.ts'
import { createOrbitCamera } from './orbit-camera.ts'
import type { OrbitCamera } from './orbit-camera.ts'

/** The 3D view and everything drawn in it. */
export interface Stage {
  /**
   * Shows a companion's avatar in place of the last one, once it is loaded and its hair has settled.
   * A later call, or `dispose`, supersedes one still loading, which then resolves showing nothing.
   */
  readonly show: (companion: Companion) => Promise<void>
  /** Sets what the avatar is doing. It applies to the avatars shown later, too. */
  readonly setState: (state: State) => void
  /**
   * Has the avatar play a gesture once over its state, and does nothing while none is shown.
   * @param clip - The path of the gesture's clip under the plugin's backend. It resolves once the clip
   * starts, and rejects when it cannot be loaded. A later gesture supersedes one still loading.
   */
  readonly playGesture: (clip: string) => Promise<void>
  /**
   * Has the avatar's mouth follow a voice: `heard` is asked each frame what sounds at that moment, and
   * the mouth closes while it answers undefined. It applies to the avatars shown later, too.
   */
  readonly followVoice: (heard: () => Spectrum | undefined) => void
  /** Stops drawing and frees everything the stage holds. */
  readonly dispose: () => void
}

/** Creates a stage that fills an element. */
export type CreateStage = (container: HTMLElement, loadFile: LoadFile) => Stage

// A slow frame moves the avatar on by no more than this, or its hair would fly
const LONGEST_STEP = 0.05

function createLight(): DirectionalLight {
  const light = new DirectionalLight(0xff_ff_ff, Math.PI)
  light.position.set(1, 1, 1)
  return light
}

function keepFilled(
  container: HTMLElement,
  renderer: WebGPURenderer,
  orbit: OrbitCamera,
): ResizeObserver {
  const observer = new ResizeObserver(() => {
    const { clientWidth, clientHeight } = container
    if (clientWidth === 0 || clientHeight === 0) return
    renderer.setSize(clientWidth, clientHeight)
    orbit.setAspect(clientWidth / clientHeight)
  })
  observer.observe(container)
  return observer
}

/**
 * Creates a stage that fills an element, drawing with WebGPU, or WebGL 2 where there is none.
 * @param container - The element the stage fills and hears the pointer on.
 * @param loadFile - Fetches the companions' files.
 * @returns The stage, empty.
 */
export function createStage(container: HTMLElement, loadFile: LoadFile): Stage {
  const renderer = new WebGPURenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(window.devicePixelRatio)
  container.append(renderer.domElement)
  const orbit = createOrbitCamera(container)
  const scene = new Scene().add(createLight())
  const timer = new Timer()
  timer.connect(document)
  let shown: Avatar | undefined
  let state: State = 'idle'
  let voice: (() => Spectrum | undefined) | undefined
  // Counts the calls that supersede a load in hand
  let turn = 0

  const observer = keepFilled(container, renderer, orbit)

  const draw = (time: number): void => {
    timer.update(time)
    shown?.update(Math.min(timer.getDelta(), LONGEST_STEP), orbit.camera.position, voice?.())
    orbit.update()
    renderer.render(scene, orbit.camera)
  }

  const replace = (avatar: Avatar | undefined): void => {
    shown?.object.removeFromParent()
    shown?.dispose()
    shown = avatar
  }

  return {
    show: async (companion) => {
      turn += 1
      const mine = turn
      const [avatar] = await Promise.all([loadAvatar(companion, loadFile), renderer.init()])
      if (mine !== turn) {
        avatar.dispose()
        return
      }
      replace(avatar)
      avatar.setState(state)
      orbit.frame(avatar.body)
      scene.add(avatar.object)
      await renderer.setAnimationLoop(draw)
    },
    setState: (next) => {
      state = next
      shown?.setState(next)
    },
    playGesture: (clip) => shown?.playGesture(clip) ?? Promise.resolve(),
    followVoice: (heard) => {
      voice = heard
    },
    dispose: () => {
      turn += 1
      void renderer.setAnimationLoop(null)
      observer.disconnect()
      timer.dispose()
      orbit.dispose()
      replace(undefined)
      void renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
