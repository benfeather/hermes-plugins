import { PerspectiveCamera } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

import { aimHeight, distancesFor, FIELD_OF_VIEW } from './framing.ts'
import type { Body } from './framing.ts'

/** A camera the user orbits by dragging and moves by scrolling, within limits. */
export interface OrbitCamera {
  readonly camera: PerspectiveCamera
  /** Frames a body from the thighs up, and limits scrolling to between its bust and all of it. */
  readonly frame: (body: Body) => void
  /** Fits the camera to a pane's width over its height. */
  readonly setAspect: (aspect: number) => void
  /** Follows the user's dragging and scrolling, once per drawn frame. */
  readonly update: () => void
  readonly dispose: () => void
}

// The avatar is seen from any side but the back, from a little above to a little below
const MAX_TURN = Math.PI / 2
const HIGHEST = Math.PI * 0.35
const LOWEST = Math.PI * 0.55

/**
 * Creates a camera that an element's drags and scrolls move.
 * @param element - The element that hears the pointer.
 * @returns The camera.
 */
export function createOrbitCamera(element: HTMLElement): OrbitCamera {
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 50)
  camera.position.z = 1
  const controls = new OrbitControls(camera, element)
  controls.enablePan = false
  controls.enableDamping = true
  controls.minAzimuthAngle = -MAX_TURN
  controls.maxAzimuthAngle = MAX_TURN
  controls.minPolarAngle = HIGHEST
  controls.maxPolarAngle = LOWEST
  let framed: Body | undefined
  const update = (): void => {
    controls.update()
    if (framed === undefined) return
    const rise = aimHeight(framed, controls.getDistance()) - controls.target.y
    controls.target.y += rise
    camera.position.y += rise
  }
  return {
    camera,
    frame: (body) => {
      framed = body
      const { nearest, opening, farthest } = distancesFor(body)
      controls.minDistance = nearest
      controls.maxDistance = farthest
      controls.target.set(0, aimHeight(body, opening), 0)
      camera.position.set(0, controls.target.y, opening)
      update()
    },
    setAspect: (aspect) => {
      camera.aspect = aspect
      camera.updateProjectionMatrix()
    },
    update,
    dispose: () => {
      controls.dispose()
    },
  }
}
