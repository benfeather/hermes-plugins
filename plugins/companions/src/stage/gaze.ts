import type { VRM } from '@pixiv/three-vrm'
import { Quaternion, Vector3 } from 'three'

import { bodyAxes } from './overlay.ts'
import type { Overlay } from './overlay.ts'

/** An avatar's look towards whoever watches it. */
export interface Gaze {
  /** Turns the head part of the way to the watcher, over the clip's pose. */
  readonly turnHead: (delta: number, watcher: Vector3) => void
  /** Turns the eyes the rest of the way, within the model's own limits, once the body is posed. */
  readonly aimEyes: () => void
}

// Share of the way to the watcher that the head turns, and the most it turns, in radians
const HEAD_SHARE = 0.4
const MOST_TURN = 0.35
// Share of the head's turn that the neck makes
const NECK_SHARE = 0.4
// How fast the gaze catches up with a watcher who moves, a second
const FOLLOW = 5

/**
 * Creates an avatar's gaze.
 * @param vrm - The avatar.
 * @param overlay - Where the head's turn is added.
 * @returns The gaze, resting where the clip looks.
 */
export function createGaze(
  vrm: Pick<VRM, 'humanoid' | 'lookAt' | 'scene'>,
  overlay: Overlay,
): Gaze {
  const { humanoid, lookAt } = vrm
  const ahead = new Vector3(0, 0, 1).applyQuaternion(bodyAxes(vrm))
  let aim: Vector3 | undefined
  return {
    turnHead: (delta, watcher) => {
      aim ??= watcher.clone()
      aim.lerp(watcher, 1 - Math.exp(-FOLLOW * delta))
      const head = humanoid.getNormalizedBoneNode('head')
      if (!head) return
      const facing = ahead.clone().applyQuaternion(head.getWorldQuaternion(new Quaternion()))
      const wanted = aim.clone().sub(head.getWorldPosition(new Vector3()))
      const turn = Math.min(facing.angleTo(wanted) * HEAD_SHARE, MOST_TURN)
      const axis = facing.cross(wanted).normalize()
      const neckTurn = humanoid.getNormalizedBoneNode('neck') ? turn * NECK_SHARE : 0
      overlay.turnInWorld('neck', axis, neckTurn)
      overlay.turnInWorld('head', axis, turn - neckTurn)
    },
    aimEyes: () => {
      if (!lookAt || !aim) return
      // The eyes turn from where the head is now, not where the last frame drew it
      humanoid.getRawBoneNode('head')?.updateWorldMatrix(true, false)
      lookAt.lookAt(aim)
    },
  }
}
