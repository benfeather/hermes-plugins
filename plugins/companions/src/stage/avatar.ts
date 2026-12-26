import { VRMUtils } from '@pixiv/three-vrm'
import type { VRM } from '@pixiv/three-vrm'
import { Box3, Vector3 } from 'three'
import type { Object3D } from 'three'

import type { LoadFile } from '../backend.ts'
import type { Companion, State } from '../companion.ts'
import { clipLoader } from './clip-files.ts'
import { createClipPlayer, loadClips } from './clip-player.ts'
import { createEmotions } from './face.ts'
import type { Speaking } from './face.ts'
import type { Body } from './framing.ts'
import { createVitals } from './vitals.ts'
import { createLoader, loadVrm } from './vrm-files.ts'

type Update = (delta: number, watcher?: Vector3, speaking?: Speaking) => void

/** An avatar, ready to draw. */
export interface Avatar {
  readonly object: Object3D
  /** Its body's heights, standing at rest. */
  readonly body: Body
  readonly setState: (state: State) => void
  /**
   * Loads the clip at a path and plays it once over the state's. A later call supersedes one still
   * loading, whose gesture is then left out.
   */
  readonly playGesture: (path: string) => Promise<void>
  /**
   * Moves its clip, vitals and secondary motion on by some seconds. It looks towards a watcher, and
   * its face follows its voice.
   */
  readonly update: Update
  /** Frees its GPU memory. */
  readonly dispose: () => void
}

// Hair starts across the face and falls into place over about this long
const SETTLE_SECONDS = 3
const SETTLE_STEP = 1 / 60

function measure(vrm: VRM): Body {
  vrm.scene.updateWorldMatrix(true, true)
  const height = (bone: 'spine' | 'leftUpperLeg' | 'leftLowerLeg'): number =>
    vrm.humanoid.getRawBoneNode(bone)?.getWorldPosition(new Vector3()).y ?? 0
  return {
    top: new Box3().setFromObject(vrm.scene).max.y,
    waist: height('spine'),
    thighs: (height('leftUpperLeg') + height('leftLowerLeg')) / 2,
  }
}

/**
 * Loads a companion's avatar and clips, and settles its hair in the idle state.
 * @param companion - The companion to load.
 * @param loadFile - Fetches each of its files.
 * @returns The avatar, idling, with its hair at rest.
 * @throws {Error} When a file cannot be fetched.
 * @throws {TypeError} When a file is not a VRM or a VRM Animation.
 */
export async function loadAvatar(companion: Companion, loadFile: LoadFile): Promise<Avatar> {
  const loader = createLoader()
  const vrm = await loadVrm(loader, await loadFile(companion.avatar))
  const clipAt = clipLoader(vrm, loader, loadFile)
  const clips = await loadClips(companion.clips, clipAt)
  const body = measure(vrm)
  const player = createClipPlayer(vrm.scene, clips)
  const vitals = createVitals(vrm)
  const emotions = createEmotions(vrm)
  const update: Update = (delta, watcher, speaking) => {
    player.update(delta)
    emotions(delta, speaking?.emotion)
    vitals.update(delta, watcher, speaking?.heard)
  }
  for (let time = 0; time < SETTLE_SECONDS; time += SETTLE_STEP) update(SETTLE_STEP)
  // Counts the gestures asked for
  let turn = 0
  return {
    object: vrm.scene,
    body,
    setState: player.setState,
    playGesture: async (path) => {
      turn += 1
      const mine = turn
      const clip = await clipAt(path)
      if (mine === turn) player.playGesture(clip)
    },
    update,
    dispose: () => {
      VRMUtils.deepDispose(vrm.scene)
    },
  }
}
