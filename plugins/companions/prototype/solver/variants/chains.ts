// Sorts an avatar's spring chains into the pieces of cloth and hair they make up.
import type { VRM } from '@pixiv/three-vrm'
import { Vector3 } from 'three'
import type { Object3D } from 'three'

/** Chains that move as one piece. */
export interface Piece {
  readonly kind: 'skirt' | 'back hair' | 'strands'
  /** The body's bone it hangs from. */
  readonly anchor: Object3D
  /** Each chain's bones, root first, neighbours next to each other. */
  readonly chains: readonly (readonly Object3D[])[]
}

// Neighbours further apart than this share of the usual gap are two locks, not one sheet
const WIDEST_GAP = 2.5
const LEAST_GAP = 0.05

const placeOf = (object: Object3D | undefined): Vector3 =>
  object?.getWorldPosition(new Vector3()) ?? new Vector3()

function chainsOf(vrm: VRM): Object3D[][] {
  const bones = new Set<Object3D>()
  for (const { bone, child } of vrm.springBoneManager?.joints ?? []) {
    bones.add(bone)
    if (child) bones.add(child)
  }
  const roots = [...bones].filter(({ parent }) => !(parent && bones.has(parent)))
  return roots.map((root) => {
    const chain = [root]
    for (let next = root; ; ) {
      const child = next.children.find((each) => bones.has(each))
      if (!child) return chain
      chain.push(child)
      next = child
    }
  })
}

function anchorOf(vrm: VRM, bone: Object3D): Object3D {
  const body = new Set(Object.values(vrm.humanoid.rawHumanBones).map(({ node }) => node))
  for (let at = bone.parent; at; at = at.parent) if (body.has(at)) return at
  return vrm.scene
}

const middle = (chains: readonly (readonly Object3D[])[]): Vector3 => {
  const roots = chains.map(([root]) => placeOf(root))
  return roots.reduce((sum, at) => sum.add(at), new Vector3()).divideScalar(roots.length)
}

// Round the upright axis from the front, so that a sheet's seam falls at the face
const heading = (at: Vector3, centre: Vector3): number => {
  const turn = Math.atan2(at.x - centre.x, at.z - centre.z)
  return turn < 0 ? turn + 2 * Math.PI : turn
}

function split(chains: readonly Object3D[][]): Object3D[][][] {
  const gaps = chains.slice(1).map((chain, i) => placeOf(chain[0]).distanceTo(placeOf(chains[i]?.[0])))
  const usual = gaps.toSorted((a, b) => a - b)[Math.floor(gaps.length / 2)] ?? 0
  const sheets: Object3D[][][] = [[]]
  chains.forEach((chain, i) => {
    const gap = gaps[i - 1] ?? 0
    if (gap > Math.max(usual * WIDEST_GAP, LEAST_GAP)) sheets.push([])
    sheets.at(-1)?.push(chain)
  })
  return sheets
}

function kindOf(chain: readonly Object3D[], anchor: Object3D, head: Object3D | null): Piece['kind'] {
  const [root] = chain
  if (/skirt/iu.test(root?.name ?? '')) return 'skirt'
  // `aho` are the loose hairs that stand off the rest
  if (anchor !== head || /aho|ear/iu.test(root?.name ?? '')) return 'strands'
  const behind = placeOf(chain.at(-1)).z < placeOf(head).z - 0.01
  return behind ? 'back hair' : 'strands'
}

/**
 * Groups an avatar's chains, standing at rest: skirts round the hips, back hair by layer, and the rest
 * as strands.
 */
export function piecesOf(vrm: VRM): Piece[] {
  const head = vrm.humanoid.getRawBoneNode('head')
  const groups = new Map<string, { kind: Piece['kind']; anchor: Object3D; chains: Object3D[][] }>()
  for (const chain of chainsOf(vrm)) {
    const anchor = anchorOf(vrm, chain[0] ?? vrm.scene)
    const kind = kindOf(chain, anchor, head)
    // Locks of one layer of hair share a parent bone where the maker rigged layers
    const layer = kind === 'back hair' ? chain[0]?.parent?.uuid : ''
    const key = [kind, anchor.uuid, layer].join()
    const group = groups.get(key) ?? { kind, anchor, chains: [] }
    group.chains.push(chain)
    groups.set(key, group)
  }
  return [...groups.values()].flatMap(({ kind, anchor, chains }): Piece[] => {
    const centre = kind === 'back hair' ? placeOf(head ?? undefined) : middle(chains)
    const ordered = chains.toSorted((a, b) => heading(placeOf(a[0]), centre) - heading(placeOf(b[0]), centre))
    if (kind !== 'back hair') return [{ kind, anchor, chains: ordered }]
    return split(ordered).map((sheet) => ({ kind, anchor, chains: sheet }))
  })
}
