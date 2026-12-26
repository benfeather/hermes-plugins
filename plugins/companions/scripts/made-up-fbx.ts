// made-up-fbx.ts: writes two made-up FBX files into a folder for clip-check.sh. `wave.fbx` has the shape of
// a Mixamo download, and `other.fbx` is the same animation on another rig.
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { argv } from 'node:process'

import { binaryFbx } from '../tests/support/fbx-file.ts'
import { madeUpMixamo } from '../tests/support/made-up-mixamo.ts'

const [, , folder] = argv
if (folder === undefined) throw new Error('usage: made-up-fbx.ts <folder>')
const files = {
  'wave.fbx': madeUpMixamo(),
  'other.fbx': madeUpMixamo({ prefix: 'Bip001 ', animation: 'Take 001' }),
}
await Promise.all(
  Object.entries(files).map(([name, nodes]) =>
    writeFile(path.join(folder, name), binaryFbx(nodes)),
  ),
)
