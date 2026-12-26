/// <reference types="node" />
/// <reference lib="es2023" />
// arm-check.ts: checks that no avatar's arms sink into its body. It plays each default clip on the
// bundled avatar and on every VRM in a folder, without a GPU, and prints how deep the deepest arm or
// hand bone reaches inside the torso, hips and thighs. It exits 1 when one is past its limit.
//
//   bun plugins/companions/scripts/arm-check.ts <folder> [--no-offset]
//
// `--no-offset` plays the clips as they are, without the arm offset, to show what it fixes.
//
// The limit is 1 cm, for the bone and not the skin. A bone should stay outside the body, at 0 or less,
// and 1 cm is the measurement's own error: the body is cut in slices 2 cm high and 10 degrees wide,
// each as wide as its farthest point, which makes it up to about that much fatter than the mesh. The
// thinnest forearm among these models is 4 cm across, so an arm at the limit still shows. Folded arms
// rest on the chest by design, but they lie on it and need no limit of their own.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'

import { VRM, VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm'
import {
  createVRMAnimationClip,
  VRMAnimation,
  VRMAnimationLoaderPlugin,
} from '@pixiv/three-vrm-animation'
import { Texture } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { clipFitter } from '../src/stage/arm-offset.ts'
import { armDepthMeter } from '../src/stage/arm-depth.ts'

const DEFAULTS = path.join(import.meta.dirname, '../dashboard/defaults')
const LIMIT = 0.01

const loader = new GLTFLoader()
loader.register((parser) => new VRMLoaderPlugin(parser))
loader.register((parser) => new VRMAnimationLoaderPlugin(parser))
// Decoding a picture needs a browser, and no measurement needs the picture
loader.register(() => ({
  name: 'blank-textures',
  loadTexture: () => Promise.resolve(new Texture()),
}))

async function load(file: string): Promise<Record<string, unknown>> {
  return (await loader.parseAsync(new Uint8Array(readFileSync(file)).buffer, '')).userData
}

async function loadAnimations(): Promise<Map<string, VRMAnimation>> {
  const folder = path.join(DEFAULTS, 'clips')
  const files = readdirSync(folder)
    .filter((file) => file.endsWith('.vrma'))
    .toSorted()
  const loaded = files.map(async (file) => {
    const { vrmAnimations } = await load(path.join(folder, file))
    const animation: unknown = Array.isArray(vrmAnimations) ? vrmAnimations[0] : undefined
    if (!(animation instanceof VRMAnimation)) throw new TypeError(`${file} is not a clip.`)
    return [path.basename(file, '.vrma'), animation] as const
  })
  return new Map(await Promise.all(loaded))
}

const { values, positionals } = parseArgs({
  options: { 'no-offset': { type: 'boolean', default: false } },
  allowPositionals: true,
})
const [folder] = positionals
if (!folder) throw new Error('Name the folder that holds the VRM files.')
const models = readdirSync(folder)
  .filter((file) => file.endsWith('.vrm'))
  .toSorted()
  .map((file) => path.join(folder, file))
if (models.length === 0) throw new Error(`${folder} holds no VRM file.`)

const animations = await loadAnimations()
const print = (cells: readonly string[]): void => {
  const [model = '', clip = '', depth = '', verdict = ''] = cells
  process.stdout.write(`${model.padEnd(34)}${clip.padEnd(13)}${depth.padStart(9)}  ${verdict}\n`)
}
print(['model', 'clip', 'depth cm', 'verdict'])
for (const file of [path.join(DEFAULTS, 'avatar.vrm'), ...models]) {
  // oxlint-disable-next-line eslint/no-await-in-loop -- one model in memory at a time
  const { vrm } = await load(file)
  if (!(vrm instanceof VRM)) throw new TypeError(`${file} is not a VRM file.`)
  VRMUtils.rotateVRM0(vrm)
  const fitClip = clipFitter(vrm)
  const depthOf = armDepthMeter(vrm)
  for (const [name, animation] of animations) {
    const clip = createVRMAnimationClip(animation, vrm)
    const depth = depthOf(values['no-offset'] ? clip : fitClip(clip))
    const passes = depth <= LIMIT
    if (!passes) process.exitCode = 1
    const cells = [(depth * 100).toFixed(1), passes ? 'ok' : 'FAILED']
    print([path.basename(file), name, ...cells])
  }
}
