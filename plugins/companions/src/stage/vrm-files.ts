import { MToonMaterialLoaderPlugin, VRM, VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm'
import {
  createVRMAnimationClip,
  VRMAnimation,
  VRMAnimationLoaderPlugin,
} from '@pixiv/three-vrm-animation'
import { MToonNodeMaterial } from '@pixiv/three-vrm/nodes'
import type { AnimationClip } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { isFbx, loadMixamoClip } from './mixamo/mixamo-clip.ts'

/**
 * Creates the loader that reads avatars and VRM Animations.
 * @returns The loader.
 */
export function createLoader(): GLTFLoader {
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

/**
 * Reads an avatar from a VRM file's bytes.
 * @param loader - The loader.
 * @param file - The file's bytes.
 * @returns The avatar's VRM, facing the camera.
 * @throws {TypeError} When the file is not a VRM.
 */
export async function loadVrm(loader: GLTFLoader, file: ArrayBuffer): Promise<VRM> {
  const vrm: unknown = (await loader.parseAsync(file, '')).userData['vrm']
  if (!(vrm instanceof VRM)) throw new TypeError('The avatar is not a VRM file.')
  VRMUtils.rotateVRM0(vrm)
  // A skinned mesh is culled by its bounds at rest, which a clip moves it out of
  vrm.scene.traverse((object) => {
    object.frustumCulled = false
  })
  return vrm
}

/**
 * Reads a clip from the bytes of a VRM Animation or a Mixamo FBX, fitted to one avatar's bones.
 * @param loader - The loader.
 * @param file - The file's bytes.
 * @param vrm - The avatar that will play it.
 * @returns The clip.
 * @throws {TypeError} When the file is neither.
 */
export async function loadClip(
  loader: GLTFLoader,
  file: ArrayBuffer,
  vrm: VRM,
): Promise<AnimationClip> {
  if (isFbx(file)) return loadMixamoClip(file, vrm)
  const animations: unknown = (await loader.parseAsync(file, '')).userData['vrmAnimations']
  const animation: unknown = Array.isArray(animations) ? animations[0] : undefined
  if (!(animation instanceof VRMAnimation))
    throw new TypeError('A clip is not a VRM Animation file.')
  return createVRMAnimationClip(animation, vrm)
}
