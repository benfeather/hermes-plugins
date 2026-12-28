import type { Approval } from './approval.ts'
import type { Connection, ConnectionReply } from './connection.ts'
import type { CurrentSessions } from './current-sessions.ts'
import { createQuestioner } from './questioner.ts'
import type { Questioner } from './questioner.ts'
import { createProfileSession } from './session.ts'
import type { Gateway, ProfileSession } from './session.ts'
import { createSpokenView } from './speech/spoken-view.ts'
import type { Address } from './speech/spoken-view.ts'
import type { SpeechOutput, SpokenView } from './speech/spoken-view.ts'
import type { Said } from './transcript.ts'
import {
  emptyView,
  fail,
  failWithinTurn,
  send,
  withoutApproval,
  withoutConnection,
  withoutWaits,
} from './turn.ts'
import type { ConversationView } from './turn.ts'

/**
 * A conversation with one profile, in its current session, whose replies are said aloud. Calls run one
 * at a time, in order.
 */
export interface Conversation {
  /** The name of the profile it is with. */
  readonly profile: string
  /** What the conversation shows now. Its `reply` is the sentence that is heard. */
  readonly view: () => ConversationView
  /**
   * Opens the current session, if there is one, and hears each change of the view until the function
   * it returns runs. The session carries on in Hermes after that, unheard.
   */
  readonly follow: (onChange: () => void) => () => void
  /**
   * Sends a message, interrupting the reply in hand, whose sound stops at once. It starts a session when there is none.
   * It resolves to whether the gateway took the message, and never rejects: a failure is the
   * view's `error`.
   */
  readonly send: (text: string) => Promise<boolean>
  /** Leaves the current session for a new one, which starts with the next message. */
  readonly startNew: () => Promise<void>
  /** Stops the sound at once, and then the turn in hand, with no message to follow it. */
  readonly interrupt: () => Promise<void>
  /** Answers a tool call that waits for permission. A failure is the view's `error`, and it waits on. */
  readonly answer: (approval: Approval, choice: string) => Promise<void>
  /**
   * Answers a question the turn waits on, or skips it with an undefined answer. A failure is the
   * view's `error`, and the question waits on.
   */
  readonly answerQuestion: Questioner['answer']
  /**
   * Answers for the apps the turn waits on. A failure is the view's `error`, and they wait on. It
   * never rejects.
   */
  readonly answerConnection: (connection: Connection, reply: ConnectionReply) => Promise<void>
  /** Says how the user is addressing the avatar, which listens to them. */
  readonly listen: (address: Address | undefined) => void
}

function createQueue(): <T>(call: () => Promise<T>) => Promise<T> {
  let last: Promise<unknown> = Promise.resolve()
  return async (call) => {
    const before = last
    const { promise, resolve } = Promise.withResolvers<void>()
    last = promise
    await before
    try {
      return await call()
    } finally {
      resolve()
    }
  }
}

// Whether the gateway took the message. The turn in hand goes on when Hermes would not interrupt it
async function deliver(text: string, session: ProfileSession, view: SpokenView): Promise<boolean> {
  const said: Said = { role: 'user', text }
  const before = view.written()
  view.silence()
  view.show(send(before, said))
  if (before.turn !== 'none') {
    try {
      await session.interrupt()
    } catch (error) {
      view.show(failWithinTurn(before, error))
      return false
    }
  }
  try {
    await session.deliver(text)
    return true
  } catch (error) {
    const written = view.written()
    view.show({
      ...written,
      entries: written.entries.filter((entry) => entry !== said),
      approvals: before.approvals,
      questions: before.questions,
      connection: before.connection,
    })
    throw error
  }
}

// Resolves to undefined when the call fails, which is shown as `failed` has it
type Attempt = <T>(call: () => Promise<T>, failed: typeof fail) => Promise<T | undefined>

interface Interruption {
  readonly view: SpokenView
  readonly output: SpeechOutput
  readonly attempt: Attempt
}

async function interrupt(
  session: ProfileSession,
  { view, output, attempt }: Interruption,
): Promise<void> {
  // Within the user's click, as for a message
  output.speaker.unlock()
  view.silence()
  await attempt(async () => {
    if (view.written().turn === 'none') return
    await session.interrupt()
    view.show(withoutWaits(view.written()))
  }, failWithinTurn)
}

function answersIn(
  session: ProfileSession,
  view: SpokenView,
): Pick<Conversation, 'answer' | 'answerConnection'> {
  const attempt = async (answer: () => Promise<(now: ConversationView) => ConversationView>) => {
    try {
      const settle = await answer()
      view.show({ ...settle(view.written()), error: undefined })
    } catch (error) {
      view.show(failWithinTurn(view.written(), error))
    }
  }
  return {
    answer: (approval, choice) =>
      attempt(async () => {
        await session.answer(approval, choice)
        return (now) => withoutApproval(now, approval.id)
      }),
    answerConnection: (connection, reply) =>
      attempt(async () => {
        const isWaiting = await session.answerConnection(connection, reply)
        return (now) => (isWaiting ? now : withoutConnection(now, connection.id))
      }),
  }
}

/**
 * Creates a profile's conversation, which opens once it is followed.
 * @param profile - The profile's name.
 * @param gateway - The gateway.
 * @param sessions - Where the profiles' current sessions are recorded.
 * @param output - The voice and the speaker that say the replies.
 * @returns The conversation.
 */
export function createConversation(
  profile: string,
  gateway: Gateway,
  sessions: CurrentSessions,
  output: SpeechOutput,
): Conversation {
  const session = createProfileSession(profile, gateway, sessions)
  const inOrder = createQueue()
  let changed: (() => void) | undefined
  const view = createSpokenView(profile, output, () => changed?.())

  const questioner = createQuestioner(session, view)

  const attempt: Attempt = async (call, failed) => {
    try {
      return await inOrder(call)
    } catch (error) {
      view.show(failed(view.written(), error))
      return undefined
    }
  }

  const open = async (): Promise<void> => {
    view.show(await session.resume())
  }
  const leave = async (): Promise<void> => {
    await session.leave()
    view.show(emptyView)
  }
  const sendNow = async (text: string): Promise<boolean> => {
    if (!session.isOpen()) await open()
    return deliver(text, session, view)
  }

  return {
    profile,
    view: view.shown,
    follow: (onChange) => {
      changed = onChange
      output.speaker.unlock()
      const stopHearing = gateway.onEvent('*', questioner.hear)
      void attempt(open, fail)
      return () => {
        changed = undefined
        stopHearing()
        view.silence()
      }
    },
    send: async (text) => {
      // Within the user's click or key press, which is when a browser allows sound
      output.speaker.unlock()
      view.silence()
      const taken = await attempt(() => sendNow(text), fail)
      return taken ?? false
    },
    startNew: async () => {
      view.silence()
      await attempt(leave, failWithinTurn)
    },
    interrupt: () => interrupt(session, { view, output, attempt }),
    ...answersIn(session, view),
    answerQuestion: questioner.answer,
    listen: view.listen,
  }
}
