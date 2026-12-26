import { Vector3 } from 'three'

/**
 * The wind at a time, in seconds, and a place in the world. Its length is its force as a share of
 * the pull that holds a joint at rest, so it moves a stiff joint and a soft one alike.
 */
export type Wind = (time: number, place: Vector3) => Vector3

const FORCE = 0.1
// How far behind the wind runs at a place, in seconds a metre, so locks do not move as one
const LAG_ACROSS = 1.6
const LAG_DOWN = 0.9

/**
 * A light wind from the avatar's right and front, which rises, falls and veers without repeating.
 * @param time - Seconds since the wind began.
 * @param place - Where it blows.
 * @returns The wind there.
 */
export const breeze: Wind = (time, place) => {
  const local = time - place.x * LAG_ACROSS + place.y * LAG_DOWN
  const gust = 0.5 + 0.5 * Math.sin(local * 0.9 + 1.3 * Math.sin(local * 0.37))
  const flutter = 0.3 * Math.sin(local * 4.3 + Math.sin(local * 1.7))
  const heading = 0.5 + 0.5 * Math.sin(local * 0.23)
  const force = FORCE * (0.2 + gust * (0.8 + flutter))
  return new Vector3(Math.cos(heading), 0, -Math.sin(heading)).multiplyScalar(force)
}
