import { expect, it } from 'vitest'

import { aimHeight, distancesFor, FIELD_OF_VIEW } from '../src/stage/framing.ts'

const body = { top: 1.8, waist: 1.1, thighs: 0.7 }

function visible(distance: number): { readonly top: number; readonly bottom: number } {
  const half = distance * Math.tan((FIELD_OF_VIEW / 2) * (Math.PI / 180))
  const aim = aimHeight(body, distance)
  return { top: aim + half, bottom: aim - half }
}

it('keeps the whole head in the frame from every distance', () => {
  const { nearest, opening, farthest } = distancesFor(body)
  for (const distance of [nearest, opening, farthest]) {
    expect(visible(distance).top).toBeGreaterThan(body.top)
  }
})

it('reaches down to the waist up close, the thighs as it opens, and past the feet far away', () => {
  const { nearest, opening, farthest } = distancesFor(body)
  expect(visible(nearest).bottom).toBeCloseTo(body.waist)
  expect(visible(opening).bottom).toBeCloseTo(body.thighs)
  expect(visible(farthest).bottom).toBeLessThan(0)
})
