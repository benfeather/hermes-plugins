/** Moves the blinking on by some seconds, and gives how far shut the eyes are, from 0 to 1. */
export type Blink = (delta: number) => number

// Seconds the lids take to fall, stay shut and rise
const FALL = 0.06
const SHUT = 0.04
const RISE = 0.12
const BLINK = FALL + SHUT + RISE

// Seconds the eyes stay open between blinks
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
  // Squared, so that most gaps are short and a few are long
  const gap = (): number => SHORTEST_GAP + random() ** 2 * (LONGEST_GAP - SHORTEST_GAP)
  // Negative while the eyes wait open
  let time = -gap()
  return (delta) => {
    time += delta
    if (time >= BLINK) time = -gap()
    return lids(time)
  }
}
