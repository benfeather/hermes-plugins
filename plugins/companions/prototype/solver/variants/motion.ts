import type { Wind } from '../../../src/stage/wind.ts'

/** What a variant simulates, for the readout. */
export interface Counts {
  readonly chains: number
  /** Links along the chains. */
  readonly along: number
  /** Links between neighbouring chains, diagonals included. */
  readonly across: number
  /** How the chains are grouped, in words. */
  readonly groups: string
}

/** One variant's secondary motion on one avatar. */
export interface Motion {
  readonly counts: Counts
  /** Moves the simulation on by some seconds, once the body is posed. */
  readonly update: (delta: number) => void
}

/** The wind and the clock that both variants share, so each feels the same air at the same moment. */
export interface Air {
  time: number
  /** 1 is the plugin's own breeze. */
  strength: number
  readonly wind: Wind
}
