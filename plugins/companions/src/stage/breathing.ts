import { Vector3 } from 'three'

import type { Overlay } from './overlay.ts'

const SECONDS = 3.8

// Radians each part turns between the middle of a breath and either end
const CHEST = 0.025
const SHOULDERS = 0.05

const LEFT = new Vector3(1, 0, 0)
const AHEAD = new Vector3(0, 0, 1)

/**
 * Lifts the chest and shoulders with each breath, keeping the head level and the arms where they hang.
 * @param overlay - Where the movement is added.
 * @param time - Seconds since the breathing began.
 */
export function breathe(overlay: Overlay, time: number): void {
  const phase = (time / SECONDS) * 2 * Math.PI
  // Leans the wave over, as a breath goes in faster than it comes out
  const breath = Math.sin(phase + 0.4 * Math.sin(phase))
  overlay.turn('chest', LEFT, -CHEST * breath)
  overlay.turn('neck', LEFT, CHEST * breath)
  overlay.turn('leftShoulder', AHEAD, SHOULDERS * breath)
  overlay.turn('leftUpperArm', AHEAD, -SHOULDERS * breath)
  overlay.turn('rightShoulder', AHEAD, -SHOULDERS * breath)
  overlay.turn('rightUpperArm', AHEAD, SHOULDERS * breath)
}
