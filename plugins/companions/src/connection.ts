import type { host } from '@hermes/plugin-sdk'

import type { Gateway } from './session.ts'

/** A gateway that says whether the Webapp is connected to it. */
export interface WatchedGateway extends Gateway {
  readonly state: Pick<typeof host.state, 'gateway'>
}

/**
 * How long the connection stays down before it counts as lost. The Webapp redials within its first
 * second and has Hermes repeat the events of a short drop, which then needs no word to the user.
 */
export const LOST_AFTER_MS = 2000

/** Who hears of the connection. */
export interface ConnectionListener {
  /** The connection is lost. */
  readonly onLost: () => void
  /** The connection is open again, after a loss or a drop too short to be one. */
  readonly onOpen: (wasLost: boolean) => void
}

/** The Webapp's connection to the gateway, as one conversation meets it. */
export interface Connection {
  /** Hears of the connection until the function it returns runs. */
  readonly follow: (listener: ConnectionListener) => () => void
  /** Whether it has dropped, for however short a time. One that is yet to open has not. */
  readonly isDown: () => boolean
  /** Counts a drop as a loss at once, since a call has failed for it. */
  readonly lose: () => void
}

/**
 * Watches the state of the Webapp's socket to the gateway.
 * @param state - The SDK's `host.state`.
 * @returns The connection.
 */
export function createConnection(state: WatchedGateway['state']): Connection {
  let listener: ConnectionListener | undefined
  let waiting: ReturnType<typeof setTimeout> | undefined
  let lost = false

  const stopWaiting = (): void => {
    clearTimeout(waiting)
    waiting = undefined
  }
  const lose = (): void => {
    stopWaiting()
    lost = true
    listener?.onLost()
  }
  const isDown = (): boolean => lost || waiting !== undefined
  const hear = (now: string): void => {
    if (now === 'open') {
      const wasLost = lost
      stopWaiting()
      lost = false
      listener?.onOpen(wasLost)
    } else if ((now === 'closed' || now === 'error') && !isDown()) {
      waiting = setTimeout(lose, LOST_AFTER_MS)
    }
  }

  return {
    follow: (next) => {
      listener = next
      const stopHearing = state.gateway.listen(hear)
      if (state.gateway.get() !== 'open') hear(state.gateway.get())
      return () => {
        stopHearing()
        stopWaiting()
        lost = false
        listener = undefined
      }
    },
    isDown,
    lose,
  }
}
