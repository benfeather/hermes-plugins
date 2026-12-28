/**
 * How much each of some members counts in a mix. One leads, and the whole moves to it from the
 * others, so the shares always add up to 1 and none of them jumps when the lead changes.
 */
export interface Blend<Member> {
  /** Has the whole move to a member from now on. */
  readonly lead: (member: Member) => void
  /** Moves some of the whole to the member that leads. All of it is 1. */
  readonly advance: (by: number) => void
  /** A member's share, from 0 to 1. */
  readonly shareOf: (member: Member) => number
  /** The members that have a share, and the one that leads. */
  readonly members: () => Iterable<Member>
}

/**
 * Creates a blend that one member has all of.
 * @param first - The member, which leads.
 * @returns The blend.
 */
export function createBlend<Member>(first: Member): Blend<Member> {
  const shares = new Map([[first, 1]])
  let leading = first
  const shareOf = (member: Member): number => shares.get(member) ?? 0
  return {
    lead: (member) => {
      leading = member
      shares.set(member, shareOf(member))
    },
    advance: (by) => {
      const before = shareOf(leading)
      if (before === 1) return
      const after = Math.min(before + by, 1)
      for (const [member, share] of shares) {
        const left = (share * (1 - after)) / (1 - before)
        if (member === leading) shares.set(member, after)
        else if (left === 0) shares.delete(member)
        else shares.set(member, left)
      }
    },
    shareOf,
    members: () => shares.keys(),
  }
}
