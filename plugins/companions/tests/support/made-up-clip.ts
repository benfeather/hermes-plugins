const SECONDS = 1

// One chunk of a GLB file, padded to whole words
function chunk(kind: string, bytes: Uint8Array, padding: number): Uint8Array {
  const length = Math.ceil(bytes.length / 4) * 4
  const made = new Uint8Array(8 + length).fill(padding)
  new DataView(made.buffer).setUint32(0, length, true)
  made.set(new TextEncoder().encode(kind), 4)
  made.set(bytes, 8)
  return made
}

function glb(json: unknown, binary: Float32Array): ArrayBuffer {
  const chunks = [
    chunk('JSON', new TextEncoder().encode(JSON.stringify(json)), 0x20),
    chunk('BIN\0', new Uint8Array(binary.buffer), 0),
  ]
  const made = new Uint8Array(12 + chunks.reduce((sum, { length }) => sum + length, 0))
  made.set(new TextEncoder().encode('glTF'))
  const header = new DataView(made.buffer)
  header.setUint32(4, 2, true)
  header.setUint32(8, made.length, true)
  let at = 12
  for (const each of chunks) {
    made.set(each, at)
    at += each.length
  }
  return made.buffer
}

/**
 * Makes a VRM Animation up that bows the head by 60 degrees, leaves it bowed, and smiles. It moves nothing else.
 * @returns The file's bytes.
 */
export function bowWithSmile(): ArrayBuffer {
  const bowed = [Math.sin(Math.PI / 6), 0, 0, Math.cos(Math.PI / 6)]
  const times = [0, SECONDS / 2, SECONDS]
  const turns = [0, 0, 0, 1, ...bowed, ...bowed]
  // An expression's weight is the x of its node's place
  const smiles = [0, 0, 0, 1, 0, 0, 0, 0, 0]
  const parts = [times, turns, smiles]
  const offsets = [0, times.length * 4, (times.length + turns.length) * 4]
  const json = {
    asset: { version: '2.0' },
    extensionsUsed: ['VRMC_vrm_animation'],
    extensions: {
      VRMC_vrm_animation: {
        specVersion: '1.0',
        humanoid: { humanBones: { hips: { node: 0 }, head: { node: 1 } } },
        expressions: { preset: { happy: { node: 2 } } },
      },
    },
    scene: 0,
    scenes: [{ nodes: [0, 2] }],
    nodes: [
      { name: 'hips', translation: [0, 1, 0], children: [1] },
      { name: 'head', translation: [0, 0.6, 0] },
      { name: 'happy' },
    ],
    buffers: [{ byteLength: parts.flat().length * 4 }],
    bufferViews: parts.map((part, i) => ({
      buffer: 0,
      byteOffset: offsets[i],
      byteLength: part.length * 4,
    })),
    accessors: parts.map((_, i) => ({
      bufferView: i,
      componentType: 5126,
      count: times.length,
      type: ['SCALAR', 'VEC4', 'VEC3'][i],
      ...(i === 0 && { min: [0], max: [SECONDS] }),
    })),
    animations: [
      {
        samplers: [
          { input: 0, output: 1 },
          { input: 0, output: 2 },
        ],
        channels: [
          { sampler: 0, target: { node: 1, path: 'rotation' } },
          { sampler: 1, target: { node: 2, path: 'translation' } },
        ],
      },
    ],
  }
  return glb(json, new Float32Array(parts.flat()))
}
