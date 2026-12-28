import type { AppConnection, AppConnectionReply } from './app-connection.ts'
import type { Approval } from './approval.ts'
import { createConnection } from './connection.ts'
import type { Connection, WatchedGateway } from './connection.ts'
import type { CurrentSessions } from './current-sessions.ts'
import { createQuestioner } from './questioner.ts'
import type { Questioner } from './questioner.ts'
import { createProfileSession } from './session.ts'
import type { ProfileSession } from './session.ts'
import { createSpokenView } from './speech/spoken-view.ts'
import type { Address } from './speech/spoken-view.ts'
import type { SpeechOutput, SpokenView } from './speech/spoken-view.ts'
import type { Said } from './transcript.ts'
import {
  disconnect,
  emptyView,
  fail,
  failWithinTurn,
  send,
  withoutApproval,
  withoutAppConnection,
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
   * it returns runs. The session carries on in Hermes after that, unheard. A lost connection is the
   * view's `error` until the session is read again, once the connection is back.
   */
  readonly follow: (onChange: () => void) => () => void
  /**
   * Sends a message, interrupting the reply in hand, whose sound stops at once. It starts a session when there is none.
   * It resolves to whether the gateway took the message, and never rejects: a failure is the
   * view's `error`.
   */
  readonly send: (text: string) => Promise<boolean>
  /**
   * Leaves the current session for a new one, which starts with the next message. It first interrupts a
   * turn that this page started, and stays when Hermes refuses that. One of the normal chat's runs on.
   */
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
  readonly answerAppConnection: (
    appConnection: AppConnection,
    reply: AppConnectionReply,
  ) => Promise<void>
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
  if (!session.isOpen()) view.show(await session.resume())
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
      appConnection: before.appConnection,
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

interface Start {
  /** Resolves once no turn is awaited. */
  readonly passed: () => Promise<void>
  /** Told of each change of the view, and of its end. */
  readonly check: (ended?: boolean) => void
}

function createStart(view: () => ConversationView): Start {
  let start = Promise.withResolvers<void>()
  const isAwaited = (): boolean => view().turn === 'awaited'
  return {
    passed: async () => {
      if (!isAwaited()) return
      start = Promise.withResolvers()
      await start.promise
    },
    check: (ended = false) => {
      if (ended || !isAwaited()) start.resolve()
    },
  }
}

interface Leaving {
  readonly start: Start
  readonly connection: Connection
}

async function leave(
  session: ProfileSession,
  view: SpokenView,
  { start, connection }: Leaving,
): Promise<void> {
  // Hermes has nothing to interrupt before the turn starts, which it would then do unseen
  await start.passed()
  // Nobody knows what the session still runs
  if (connection.isDown()) throw new Error('The connection to Hermes is down.')
  const { turn, own } = view.written()
  if (turn === 'running' && own) {
    await session.interrupt()
    view.show(withoutWaits(view.written()))
  }
  await session.leave()
  view.show(emptyView)
}

function answersIn(
  session: ProfileSession,
  view: SpokenView,
): Pick<Conversation, 'answer' | 'answerAppConnection'> {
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
    answerAppConnection: (appConnection, reply) =>
      attempt(async () => {
        const isWaiting = await session.answerAppConnection(appConnection, reply)
        return (now) => (isWaiting ? now : withoutAppConnection(now, appConnection.id))
      }),
  }
}

interface Hearing {
  readonly gateway: WatchedGateway
  readonly connection: Connection
  readonly attempt: Attempt
  readonly questioner: Questioner
}

// Opens the session, and again whenever some of its events may have gone unheard
function hearGateway(
  session: ProfileSession,
  view: SpokenView,
  { gateway, connection, attempt, questioner }: Hearing,
): () => void {
  const open = (): void => {
    void attempt(async () => {
      view.show(await session.resume())
    }, fail)
  }
  const stopEvents = gateway.onEvent('*', (event) => {
    // The Webapp says so of a session whose events Hermes could not repeat after a drop
    if (event.type === 'session.replay_gap' && session.owns(event)) open()
    else questioner.hear(event)
  })
  const stopConnection = connection.follow({
    onLost: () => {
      session.letGo()
      view.silence()
      view.show(disconnect(view.written()))
    },
    onOpen: (wasLost) => {
      if (wasLost || !session.isOpen()) open()
    },
  })
  open()
  return () => {
    stopEvents()
    stopConnection()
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
  gateway: WatchedGateway,
  sessions: CurrentSessions,
  output: SpeechOutput,
): Conversation {
  const session = createProfileSession(profile, gateway, sessions)
  const connection = createConnection(gateway.state)
  const inOrder = createQueue()
  let changed: (() => void) | undefined
  const view = createSpokenView(profile, output, () => {
    changed?.()
    start.check()
  })
  const start = createStart(view.written)
  const questioner = createQuestioner(session, view)

  const attempt: Attempt = async (call, failed) => {
    try {
      return await inOrder(call)
    } catch (error) {
      if (connection.isDown()) connection.lose()
      else view.show(failed(view.written(), error))
      return undefined
    }
  }

  return {
    profile,
    view: view.shown,
    follow: (onChange) => {
      changed = onChange
      output.speaker.unlock()
      const stopHearing = hearGateway(session, view, { gateway, connection, attempt, questioner })
      return () => {
        changed = undefined
        stopHearing()
        start.check(true)
        view.silence()
      }
    },
    send: async (text) => {
      // Within the user's click or key press, which is when a browser allows sound
      output.speaker.unlock()
      view.silence()
      const taken = await attempt(() => deliver(text, session, view), fail)
      return taken ?? false
    },
    startNew: async () => {
      view.silence()
      await attempt(() => leave(session, view, { start, connection }), failWithinTurn)
    },
    interrupt: () => interrupt(session, { view, output, attempt }),
    ...answersIn(session, view),
    answerQuestion: questioner.answer,
    listen: view.listen,
  }
}
