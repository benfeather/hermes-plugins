import type { VRM } from '@pixiv/three-vrm'
import type { AnimationClip } from 'three'
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import type { LoadFile } from '../backend.ts'
import { clipFitter } from './arm-offset.ts'
import { loadClip } from './vrm-files.ts'

/**
 * Loads the clips of one avatar, fitted to its body. A clip moves the body alone: what its file says
 * of the face and the eyes is left out, since the vitals move those.
 * @param vrm - The avatar, as loaded: in its rest pose, at the origin.
 * @param loader - The loader.
 * @param loadFile - Fetches a clip's file.
 * @returns A function that loads the clip at a path. It rejects when the file cannot be fetched, or is
 * neither a VRM Animation nor a Mixamo FBX.
 */
export function clipLoader(
  vrm: VRM,
  loader: GLTFLoader,
  loadFile: LoadFile,
): (path: string) => Promise<AnimationClip> {
  const fitClip = clipFitter(vrm)
  const bodyTracks = new Set(
    Object.values(vrm.humanoid.normalizedHumanBones).flatMap(({ node }) => [
      `${node.name}.quaternion`,
      `${node.name}.position`,
    ]),
  )
  return async (path) => {
    const clip = await loadClip(loader, await loadFile(path), vrm)
    clip.tracks = clip.tracks.filter(({ name }) => bodyTracks.has(name))
    return fitClip(clip)
  }
}
