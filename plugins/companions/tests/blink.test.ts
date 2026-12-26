import { expect, it } from 'vitest'

import { createBlink } from '../src/stage/blink.ts'

// Evenly spread, and the same on every run
function chance(): () => number {
  let seed = 0
  return () => {
    seed = (seed + 0.618_034) % 1
    return seed
  }
}

// When each blink starts and ends over ten minutes, and how far it shuts the eyes
function blinks(rate: number): { start: number; end: number; most: number }[] {
  const blink = createBlink(chance())
  const seen: { start: number; end: number; most: number }[] = []
  let shut = 0
  for (let frame = 1; frame <= 600 * rate; frame += 1) {
    const next = blink(1 / rate)
    if (next > 0 && shut === 0) seen.push({ start: frame / rate, end: 0, most: 0 })
    const now = seen.at(-1)
    if (now && next > 0) {
      now.end = frame / rate
      now.most = Math.max(now.most, next)
    }
    shut = next
  }
  return seen
}

it('waits a different time before each blink', () => {
  const seen = blinks(60)
  const gaps = seen.slice(1).map(({ start }, i) => start - seen[i]!.end)
  expect(seen.length).toBeGreaterThan(60)
  expect(Math.max(...gaps)).toBeGreaterThan(Math.min(...gaps) * 3)
  expect(new Set(gaps.slice(0, 20).map((gap) => gap.toFixed(1))).size).toBeGreaterThan(10)
})

it.each([20, 60, 144])('ends each blink before the next at %i frames a second', (rate) => {
  const seen = blinks(rate)
  for (const { start, end, most } of seen) {
    expect(end - start).toBeLessThan(0.4)
    expect(most).toBeGreaterThan(0.9)
  }
  for (const [i, { start }] of seen.slice(1).entries()) {
    expect(start - seen[i]!.end).toBeGreaterThan(0.5)
  }
})
