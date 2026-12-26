/** The forces on one spring joint, in three-vrm's units: metres a second, and a share of speed. */
export interface Spring {
  readonly stiffness: number
  readonly gravityPower: number
  readonly dragForce: number
}

/**
 * Seconds in one step of the springs. A joint's settings act once per step, so the same settings
 * mean the same movement only at one step.
 */
export const SPRING_STEP = 1 / 60

// The quickest a joint may swing and still count as soft, in radians a second
const SOFT = 8
// How much of a stiffer joint's extra quickness it keeps, so a fringe stays firmer than a ponytail
const KEPT = 0.25
// Below 1 a joint swings past its rest before it settles
const DAMPING = 0.4
// Least pull down, as a share of the pull to rest, so that a lock hangs when the head tilts
const LEAST_GRAVITY = 0.15

/**
 * Slows a joint that snaps to its rest until it swings like hair or cloth. How quick a joint is
 * depends on its length too, so models tuned at any scale come out alike.
 * @param spring - The joint as its model ships it.
 * @param length - The joint's length, in metres.
 * @returns The joint's new forces, or the same spring when it is already soft.
 */
export function soften(spring: Spring, length: number): Spring {
  const pull = spring.stiffness + spring.gravityPower
  const quickness = Math.sqrt(pull / (length * SPRING_STEP))
  if (!(length > 0) || quickness <= SOFT) return spring
  const slowed = SOFT * (quickness / SOFT) ** KEPT
  const stiffness = spring.stiffness * (slowed / quickness) ** 2
  const gravity = spring.gravityPower * (slowed / quickness) ** 2
  // The solver's decay per step, solved for the drag that damps a swing this quick
  const decay = Math.exp(-2 * DAMPING * slowed * SPRING_STEP)
  return {
    stiffness,
    gravityPower: Math.max(gravity, stiffness * LEAST_GRAVITY),
    dragForce: 1 - decay * (1 + (slowed * SPRING_STEP) ** 2),
  }
}
