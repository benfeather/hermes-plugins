/** The heights, in metres, that the camera frames an avatar's body by. */
export interface Body {
  /** The top of the head, with its hair. */
  readonly top: number
  /** Where the bust ends: the base of the spine. */
  readonly waist: number
  /** The middle of the thighs. */
  readonly thighs: number
}

/** How far the camera stands from the avatar: as it opens, and at its limits. */
export interface Distances {
  /** Shows the bust. */
  readonly nearest: number
  /** Shows the avatar from the thighs up. */
  readonly opening: number
  /** Shows the whole body. */
  readonly farthest: number
}

/** The camera's vertical field of view, in degrees: narrow, so a face keeps its proportions. */
export const FIELD_OF_VIEW = 30

// Shares of the frame's height left empty above the head and below the feet
const HEADROOM = 0.08
const FOOTROOM = 0.08

const HEIGHT_PER_DISTANCE = 2 * Math.tan((FIELD_OF_VIEW * Math.PI) / 360)

function distanceToShow(top: number, bottom: number, footroom = 0): number {
  return (top - bottom) / (1 - HEADROOM - footroom) / HEIGHT_PER_DISTANCE
}

/**
 * The camera's distances for a body.
 * @param body - The body's heights.
 * @returns The distances that show the bust, the body from the thighs up, and all of it.
 */
export function distancesFor(body: Body): Distances {
  return {
    nearest: distanceToShow(body.top, body.waist),
    opening: distanceToShow(body.top, body.thighs),
    farthest: distanceToShow(body.top, 0, FOOTROOM),
  }
}

/**
 * The height the camera looks at from a distance. It keeps the head at the top of the frame, so
 * moving the camera only changes how far down the body the frame reaches.
 * @param body - The body's heights.
 * @param distance - The camera's distance from the avatar.
 * @returns The height to aim at, in metres.
 */
export function aimHeight(body: Body, distance: number): number {
  return body.top - (0.5 - HEADROOM) * distance * HEIGHT_PER_DISTANCE
}
