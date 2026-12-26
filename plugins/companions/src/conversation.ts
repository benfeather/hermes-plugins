import type { CurrentSessions } from './current-sessions.ts'
import { createProfileSession } from './session.ts'
import type { Gateway } from './session.ts'
import type { Said } from './transcript.ts'
import { emptyView, fail, hear, send } from './turn.ts'
import type { ConversationView } from './turn.ts'

/** A conversation with one profile, in its current session. Calls run one at a time, in order. */
export interface Conversation {
  /** What the conversation shows now. */
  readonly view: () => ConversationView
  /**
   * Opens the current session, if there is one, and hears each change of the view until the function
   * it returns runs. The session carries on in Hermes after that.
   */
  readonly follow: (onChange: () => void) => () => void
  /**
   * Sends a message, interrupting the reply in hand. It starts a session when there is none.
   * It resolves to whether the gateway took the message, and never rejects: a failure is the
   * view's `error`.
   */
  readonly send: (text: string) => Promise<boolean>
  /** Leaves the current session for a new one, which starts with the next message. */
  readonly startNew: () => Promise<void>
}

// Runs calls one at a time, each once those before it have ended, whether or not they failed
function createQueue(): (call: () => Promise<void>) => Promise<void> {
  let last: Promise<unknown> = Promise.resolve()
  return async (call) => {
    const before = last
    const { promise, resolve } = Promise.withResolvers<void>()
    last = promise
    await before
    try {
      await call()
    } finally {
      resolve()
    }
  }
}

/**
 * Creates a profile's conversation, which opens once it is followed.
 * @param profile - The profile's name.
 * @param gateway - The gateway.
 * @param sessions - Where the profiles' current sessions are recorded.
 * @returns The conversation.
 */
export function createConversation(
  profile: string,
  gateway: Gateway,
  sessions: CurrentSessions,
): Conversation {
  const session = createProfileSession(profile, gateway, sessions)
  const inOrder = createQueue()
  let view = emptyView
  let changed: (() => void) | undefined

  const show = (next: ConversationView): void => {
    view = next
    changed?.()
  }
  const attempt = async (call: () => Promise<void>): Promise<boolean> => {
    try {
      await inOrder(call)
      return true
    } catch (error) {
      show(fail(view, error))
      return false
    }
  }

  const open = async (): Promise<void> => {
    show(await session.resume())
  }
  const leave = async (): Promise<void> => {
    await session.leave()
    show(emptyView)
  }
  const sendNow = async (text: string): Promise<void> => {
    if (!session.isOpen()) await open()
    const said: Said = { role: 'user', text }
    const interrupting = view.turn !== 'none'
    show(send(view, said))
    try {
      await session.deliver(text, interrupting)
    } catch (error) {
      show({ ...view, entries: view.entries.filter((entry) => entry !== said) })
      throw error
    }
  }

  return {
    view: () => view,
    follow: (onChange) => {
      changed = onChange
      const stopHearing = gateway.onEvent('*', (event) => {
        if (session.owns(event)) show(hear(view, event))
      })
      void attempt(open)
      return () => {
        changed = undefined
        stopHearing()
      }
    },
    send: (text) => attempt(() => sendNow(text)),
    startNew: async () => {
      await attempt(leave)
    },
  }
}
