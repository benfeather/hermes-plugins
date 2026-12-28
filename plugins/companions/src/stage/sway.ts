import type { VRM } from '@pixiv/three-vrm'
import { Vector3 } from 'three'

import type { Overlay } from './overlay.ts'

const SIDEWAYS = 0.016
const TO_AND_FRO = 0.006
const BALANCE = 0.6

const LEFT = new Vector3(1, 0, 0)
const AHEAD = new Vector3(0, 0, 1)

function drift(time: number, seconds: number): number {
  const phase = (time / seconds) * 2 * Math.PI
  return 0.65 * Math.sin(phase) + 0.35 * Math.sin(phase * 0.618 + 1)
}

/**
 * Shifts an avatar's weight from foot to foot, with its feet planted.
 * @param vrm - The avatar.
 * @param overlay - Where the movement is added.
 * @param time - Seconds since the swaying began.
 */
export function sway(vrm: Pick<VRM, 'humanoid'>, overlay: Overlay, time: number): void {
  const hips = vrm.humanoid.getNormalizedBoneNode('hips')
  const leg = vrm.humanoid.getNormalizedBoneNode('leftUpperLeg')
  const foot = vrm.humanoid.getNormalizedBoneNode('leftFoot')
  if (!hips || !leg || !foot) return
  const reach = (): Vector3 => hips.worldToLocal(foot.getWorldPosition(new Vector3()))
  const planted = reach()
  for (const [axis, lean] of [
    [AHEAD, SIDEWAYS * drift(time, 8.3)],
    [LEFT, TO_AND_FRO * drift(time, 6.1)],
  ] as const) {
    for (const name of ['leftUpperLeg', 'rightUpperLeg'] as const) overlay.turn(name, axis, lean)
    for (const name of ['leftFoot', 'rightFoot'] as const) overlay.turn(name, axis, -lean)
    overlay.turn('spine', axis, -lean * BALANCE)
  }
  overlay.shiftHips(planted.sub(reach()))
}
