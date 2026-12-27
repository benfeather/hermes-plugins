/** Moves the blinking on by some seconds, and gives how far shut the eyes are, from 0 to 1. */
export type Blink = (delta: number) => number

const FALL = 0.06
const SHUT = 0.04
const RISE = 0.12
const BLINK = FALL + SHUT + RISE

const SHORTEST_GAP = 1.2
const LONGEST_GAP = 6.5

function lids(time: number): number {
  if (time < FALL) return Math.max(time / FALL, 0)
  if (time < FALL + SHUT) return 1
  return Math.max(1 - (time - FALL - SHUT) / RISE, 0)
}

/**
 * Blinks at irregular intervals, each blink over before the next one waits its turn.
 * @param random - Gives a number from 0 up to 1, as `Math.random` does.
 * @returns The blinking, eyes open.
 */
export function createBlink(random: () => number): Blink {
  const gap = (): number => SHORTEST_GAP + random() ** 2 * (LONGEST_GAP - SHORTEST_GAP)
  let time = -gap()
  return (delta) => {
    time += delta
    if (time >= BLINK) time = -gap()
    return lids(time)
  }
}
