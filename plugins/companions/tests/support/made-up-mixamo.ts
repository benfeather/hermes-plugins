import type { FbxNode, FbxValue } from './fbx-file.ts'

type Triple = readonly [number, number, number]

interface RigBone {
  readonly name: string
  readonly parent?: string
  /** From its parent, in centimetres, along the parent's own axes. */
  readonly at: Triple
  /** Its turn at rest, in degrees. */
  readonly rest?: Triple
}

/** What a bone does halfway through the clip. It starts and ends at rest. */
interface Move {
  readonly bone: string
  readonly property: 'Lcl Translation' | 'Lcl Rotation'
  readonly from: Triple
  readonly to: Triple
}

/** How a made-up file differs from a Mixamo download. */
export interface RigOptions {
  /** What the names of its bones start with. */
  readonly prefix?: string
  /** The name of its animation. */
  readonly animation?: string
}

/** How long the clip lasts, in seconds. */
export const SECONDS = 2

// FBX counts time in these
const TICKS_PER_SECOND = 46_186_158_000n

// As in Mixamo's rig, a limb's bones point along their own y, so those of a leg are upside down at rest
const BONES: readonly RigBone[] = [
  { name: 'Hips', at: [0, 100, 0] },
  { name: 'Spine', parent: 'Hips', at: [0, 10, 0] },
  { name: 'Head', parent: 'Spine', at: [0, 50, 0] },
  ...(['Left', 'Right'] as const).flatMap((side) => {
    const out = side === 'Left' ? 1 : -1
    return [
      { name: `${side}UpLeg`, parent: 'Hips', at: [9 * out, -5, 0], rest: [0, 0, 180] },
      { name: `${side}Leg`, parent: `${side}UpLeg`, at: [0, 45, 0] },
      { name: `${side}Foot`, parent: `${side}Leg`, at: [0, 42, 0] },
      { name: `${side}Arm`, parent: 'Spine', at: [18 * out, 35, 0], rest: [0, 0, -90 * out] },
      { name: `${side}ForeArm`, parent: `${side}Arm`, at: [0, 28, 0] },
      { name: `${side}Hand`, parent: `${side}ForeArm`, at: [0, 27, 0] },
    ] as const
  }),
]

const MOVES: readonly Move[] = [
  { bone: 'Hips', property: 'Lcl Translation', from: [0, 100, 0], to: [0, 50, 20] },
  { bone: 'Hips', property: 'Lcl Rotation', from: [0, 0, 0], to: [0, 90, 0] },
  { bone: 'LeftUpLeg', property: 'Lcl Rotation', from: [0, 0, 180], to: [90, 0, 180] },
  { bone: 'LeftForeArm', property: 'Lcl Rotation', from: [0, 0, 0], to: [0, 0, 90] },
]

const LAYER = 2n
const STACK = 1n
const idOf = (bone: string): bigint => BigInt(100 + BONES.findIndex(({ name }) => name === bone))

function property(name: string, value: Triple): FbxNode {
  return { name: 'P', values: [name, name, '', 'A', ...value] }
}

function link(from: bigint, to: bigint, as?: string): FbxNode {
  const kind = as === undefined ? 'OO' : 'OP'
  return { name: 'C', values: [kind, from, to, ...(as === undefined ? [] : [as])] }
}

function object(name: string, values: readonly FbxValue[], children?: FbxNode[]): FbxNode {
  return { name, values, children: children ?? [{ name: 'Version', values: [100n] }] }
}

function model({ name, at, rest = [0, 0, 0] }: RigBone, prefix: string): FbxNode {
  const places = [property('Lcl Translation', at), property('Lcl Rotation', rest)]
  return object(
    'Model',
    [idOf(name), { kind: 'Model', name: `${prefix}${name}` }, 'LimbNode'],
    [{ name: 'Properties70', children: places }],
  )
}

function moveNodes(
  { bone, property: moved, from, to }: Move,
  at: number,
): { readonly objects: readonly FbxNode[]; readonly links: readonly FbxNode[] } {
  const id = BigInt(1000 + at * 10)
  const short = moved === 'Lcl Translation' ? 'T' : 'R'
  const end = BigInt(SECONDS) * TICKS_PER_SECOND
  const curves = from.map((start, axis) =>
    object(
      'AnimationCurve',
      [id + BigInt(axis) + 1n, { kind: 'AnimCurve', name: '' }, ''],
      [
        { name: 'KeyTime', values: [{ longs: [0n, end / 2n, end] }] },
        { name: 'KeyValueFloat', values: [{ floats: [start, to[axis] ?? start, start] }] },
      ],
    ),
  )
  return {
    objects: [
      object('AnimationCurveNode', [id, { kind: 'AnimCurveNode', name: short }, '']),
      ...curves,
    ],
    links: [
      link(id, LAYER),
      link(id, idOf(bone), moved),
      ...['X', 'Y', 'Z'].map((axis, i) => link(id + BigInt(i) + 1n, id, `d|${axis}`)),
    ],
  }
}

/**
 * Makes an animation up in the shape of a Mixamo download without skin. Halfway through, the body has
 * turned to its own left, crouched to half its height and stepped 20 cm ahead of where it stood. Its
 * left thigh is then raised level and its left forearm bent up. It starts and ends at rest.
 * @param options - How it differs from a Mixamo download.
 * @returns The file's top nodes.
 */
export function madeUpMixamo({
  prefix = 'mixamorig:',
  animation = 'mixamo.com',
}: RigOptions = {}): readonly FbxNode[] {
  const moves = MOVES.map((move, i) => moveNodes(move, i))
  return [
    {
      name: 'Objects',
      children: [
        ...BONES.map((bone) => model(bone, prefix)),
        object('AnimationStack', [STACK, { kind: 'AnimStack', name: animation }, '']),
        object('AnimationLayer', [LAYER, { kind: 'AnimLayer', name: 'BaseLayer' }, '']),
        ...moves.flatMap(({ objects }) => objects),
      ],
    },
    {
      name: 'Connections',
      children: [
        ...BONES.map(({ name, parent }) =>
          link(idOf(name), parent === undefined ? 0n : idOf(parent)),
        ),
        link(LAYER, STACK),
        ...moves.flatMap(({ links }) => links),
      ],
    },
  ]
}
