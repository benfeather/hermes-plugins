// Copied from src/stage/avatar.ts and src/stage/vitals.ts, which build the plugin's own secondary
// motion themselves and take no other. Changed: the motion is handed in, the clips are picked by name,
// and the clock can be set, so that a variant starts at the moment the last one stopped.
import { VRMUtils } from '@pixiv/three-vrm'
import type { VRM } from '@pixiv/three-vrm'
import { MToonNodeMaterial } from '@pixiv/three-vrm/nodes'
import { AnimationMixer, Box3, Vector3 } from 'three'
import type { AnimationAction } from 'three'

import { clipFitter } from '../../src/stage/arm-offset.ts'
import { breathe } from '../../src/stage/breathing.ts'
import { createFace } from '../../src/stage/face.ts'
import type { Body } from '../../src/stage/framing.ts'
import { createGaze } from '../../src/stage/gaze.ts'
import { createOverlay } from '../../src/stage/overlay.ts'
import { sway } from '../../src/stage/sway.ts'
import { createLoader, loadClip, loadVrm } from '../../src/stage/vrm-files.ts'
import type { Air, Counts, Motion } from './variants/motion.ts'

/** One avatar moved by one variant. */
export interface Avatar {
  readonly vrm: VRM
  readonly body: Body
  readonly counts: Counts
  /** The variant's own simulation, for checks that hold the body still. */
  readonly motion: Motion
  readonly play: (clip: string) => void
  readonly update: (delta: number, watcher: Vector3) => void
  /** Plays the last seconds before a moment, unseen, so hair and cloth are in motion when shown. */
  readonly settleTo: (time: number, watcher: Vector3) => void
  /** Stops the body where it is, or lets it go on, while its hair and cloth keep moving. For checks. */
  readonly hold: (held: boolean) => void
  /** Milliseconds the last update spent on the body, and on secondary motion. */
  readonly spent: { body: number; motion: number }
  readonly dispose: () => void
}

const SETTLE_SECONDS = 3
const SETTLE_STEP = 1 / 60
const FADE_SECONDS = 0.4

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

/** Loads an avatar and all the clips, and gives it one variant's secondary motion. */
export async function loadAvatar(
  file: ArrayBuffer,
  clipFiles: ReadonlyMap<string, ArrayBuffer>,
  air: Air,
  createMotion: (vrm: VRM, air: Air) => Motion,
): Promise<Avatar> {
  const loader = createLoader()
  const vrm = await loadVrm(loader, file)
  const fitClip = clipFitter(vrm)
  const mixer = new AnimationMixer(vrm.scene)
  const actions = new Map<string, AnimationAction>()
  for (const [name, bytes] of clipFiles)
    actions.set(name, mixer.clipAction(fitClip(await loadClip(loader, bytes, vrm))))
  const body = measure(vrm)
  const overlay = createOverlay(vrm)
  const gaze = createGaze(vrm, overlay)
  const face = createFace(vrm, Math.random)
  const motion = createMotion(vrm, air)
  const spent = { body: 0, motion: 0 }
  let playing: AnimationAction | undefined
  let time = 0
  let held = false

  const update = (delta: number, watcher: Vector3): void => {
    const start = performance.now()
    time += delta
    air.time = time
    if (held) {
      motion.update(delta)
      return
    }
    mixer.update(delta)
    sway(vrm, overlay, time)
    breathe(overlay, time)
    gaze.turnHead(delta, watcher)
    vrm.humanoid.update()
    overlay.clear()
    gaze.aimEyes()
    vrm.lookAt?.update(delta)
    face(delta, undefined)
    vrm.nodeConstraintManager?.update()
    for (const material of vrm.materials ?? []) if (material instanceof MToonNodeMaterial) material.update(delta)
    const posed = performance.now()
    motion.update(delta)
    spent.body = posed - start
    spent.motion = performance.now() - posed
  }

  return {
    vrm,
    body,
    counts: motion.counts,
    motion,
    spent,
    update,
    hold: (hold) => {
      held = hold
    },
    play: (clip) => {
      const next = actions.get(clip)
      if (!next || next === playing) return
      next.reset().play()
      // Clips loop from the page's own clock, so both variants are at the same point of them
      next.time = time % next.getClip().duration
      if (playing) next.crossFadeFrom(playing, FADE_SECONDS, false)
      playing = next
    },
    settleTo: (moment, watcher) => {
      time = Math.max(0, moment - SETTLE_SECONDS)
      if (playing) playing.time = time % playing.getClip().duration
      const steps = Math.round((moment - time) / SETTLE_STEP)
      for (let step = 0; step < steps; step += 1) update((moment - time) / (steps - step), watcher)
    },
    dispose: () => {
      vrm.scene.removeFromParent()
      VRMUtils.deepDispose(vrm.scene)
    },
  }
}
