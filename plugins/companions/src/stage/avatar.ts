import { MToonMaterialLoaderPlugin, VRM, VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm'
import {
  createVRMAnimationClip,
  VRMAnimation,
  VRMAnimationLoaderPlugin,
} from '@pixiv/three-vrm-animation'
import { MToonNodeMaterial } from '@pixiv/three-vrm/nodes'
import { Box3, Vector3 } from 'three'
import type { AnimationClip, Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import type { LoadFile } from '../backend.ts'
import type { Companion, State } from '../companion.ts'
import { createClipPlayer, loadClips } from './clip-player.ts'
import type { Body } from './framing.ts'
import { createVitals } from './vitals.ts'

/** An avatar, ready to draw. */
export interface Avatar {
  readonly object: Object3D
  /** Its body's heights, standing at rest. */
  readonly body: Body
  readonly setState: (state: State) => void
  /** Moves its clip, vitals and secondary motion on by some seconds. It looks towards a watcher. */
  readonly update: (delta: number, watcher?: Vector3) => void
  /** Frees its GPU memory. */
  readonly dispose: () => void
}

// Hair starts across the face and falls into place over about this long
const SETTLE_SECONDS = 3
const SETTLE_STEP = 1 / 60

function createLoader(): GLTFLoader {
  const loader = new GLTFLoader()
  loader.register(
    (parser) =>
      new VRMLoaderPlugin(parser, {
        migrateV0Surprised: true,
        mtoonMaterialPlugin: new MToonMaterialLoaderPlugin(parser, {
          materialType: MToonNodeMaterial,
        }),
      }),
  )
  loader.register((parser) => new VRMAnimationLoaderPlugin(parser))
  return loader
}

async function loadVrm(loader: GLTFLoader, file: ArrayBuffer): Promise<VRM> {
  const vrm: unknown = (await loader.parseAsync(file, '')).userData['vrm']
  if (!(vrm instanceof VRM)) throw new TypeError('The avatar is not a VRM file.')
  VRMUtils.rotateVRM0(vrm)
  // A skinned mesh is culled by its bounds at rest, which a clip moves it out of
  vrm.scene.traverse((object) => {
    object.frustumCulled = false
  })
  return vrm
}

async function loadClip(loader: GLTFLoader, file: ArrayBuffer, vrm: VRM): Promise<AnimationClip> {
  const animations: unknown = (await loader.parseAsync(file, '')).userData['vrmAnimations']
  const animation: unknown = Array.isArray(animations) ? animations[0] : undefined
  if (!(animation instanceof VRMAnimation))
    throw new TypeError('A clip is not a VRM Animation file.')
  return createVRMAnimationClip(animation, vrm)
}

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
  const clips = await loadClips(companion.clips, async (path) =>
    loadClip(loader, await loadFile(path), vrm),
  )
  const body = measure(vrm)
  const player = createClipPlayer(vrm.scene, clips)
  const vitals = createVitals(vrm)
  const update = (delta: number, watcher?: Vector3): void => {
    player.update(delta)
    vitals.update(delta, watcher)
  }
  for (let time = 0; time < SETTLE_SECONDS; time += SETTLE_STEP) update(SETTLE_STEP)
  return {
    object: vrm.scene,
    body,
    setState: player.setState,
    update,
    dispose: () => {
      VRMUtils.deepDispose(vrm.scene)
    },
  }
}
