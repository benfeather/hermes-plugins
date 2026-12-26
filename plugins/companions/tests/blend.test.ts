import { expect, it } from 'vitest'

import { createBlend } from '../src/stage/blend.ts'
import type { Blend } from '../src/stage/blend.ts'

const members = ['a', 'b', 'c'] as const
type Member = (typeof members)[number]

const sharesOf = (blend: Blend<Member>): number[] => members.map((member) => blend.shareOf(member))

it('moves the whole to the member that leads, and forgets the others', () => {
  const blend = createBlend<Member>('a')
  expect(sharesOf(blend)).toStrictEqual([1, 0, 0])
  blend.lead('b')
  blend.advance(0.25)
  expect(sharesOf(blend)).toStrictEqual([0.75, 0.25, 0])
  blend.advance(5)
  expect(sharesOf(blend)).toStrictEqual([0, 1, 0])
  expect([...blend.members()]).toStrictEqual(['b'])
})

it('keeps the shares whole, and none ever jumps, however often the lead changes', () => {
  const blend = createBlend<Member>('a')
  let before = sharesOf(blend)
  for (const [i, lead] of (['b', 'c', 'a', 'c', 'b', 'b', 'a'] as const).entries()) {
    blend.lead(lead)
    for (let step = 0; step < 3 + i; step += 1) {
      blend.advance(0.05)
      const after = sharesOf(blend)
      expect(after.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1)
      for (const [member, share] of after.entries())
        expect(Math.abs(share - before[member]!)).toBeLessThanOrEqual(0.05 + 1e-9)
      before = after
    }
  }
})
