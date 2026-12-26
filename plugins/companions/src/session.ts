// The gateway's session calls, with their answers read into the page's own terms.
import type { GatewayEvent, host } from '@hermes/plugin-sdk'

import type { CurrentSessions } from './current-sessions.ts'
import type { Approval } from './approval.ts'
import { parseTranscript, stringOf } from './transcript.ts'
import type { Row } from './transcript.ts'
import { emptyView } from './turn.ts'
import type { ConversationView } from './turn.ts'
import { openApprovals, openCalls } from './waiting-turn.ts'

/** The Webapp's connection to the gateway. */
export type Gateway = Pick<typeof host, 'request' | 'onEvent'>

/** One profile's current session, held open at the gateway once something needs it. */
export interface ProfileSession {
  /** Whether an event belongs to the session. */
  readonly owns: (event: GatewayEvent) => boolean
  readonly isOpen: () => boolean
  /** Opens the current session, if there is one, and resolves to what was said in it. */
  readonly resume: () => Promise<ConversationView>
  /**
   * Hands the profile a message, first interrupting its running turn if asked to. It starts and
   * records a session when none is open, and opens again one that Hermes let go while it was idle.
   */
  readonly deliver: (text: string, interrupting: boolean) => Promise<void>
  /** Interrupts the running turn. It does nothing in a session that Hermes let go. */
  readonly interrupt: () => Promise<void>
  /** Answers a tool call that waits for the user's permission. */
  readonly answer: (approval: Approval, choice: string) => Promise<void>
  /** Leaves the session, so the next message starts another. */
  readonly leave: () => Promise<void>
}

// The gateway's code for a session it does not know, and that of the server built into the Webapp
const NOT_FOUND: ReadonlySet<unknown> = new Set([4001, 4007])

function isNotFound(error: unknown): boolean {
  return error instanceof Error && 'code' in error && NOT_FOUND.has(error.code)
}

function record(value: unknown): Row {
  if (typeof value !== 'object' || value === null) {
    throw new TypeError('Hermes sent a malformed session.')
  }
  return { ...value }
}

function idOf(session: Row, key: string): string {
  const id = stringOf(session, key)
  if (id === '') throw new TypeError('Hermes sent a session without its ID.')
  return id
}

// A reply in hand is not among the messages. The rest of it is heard, and its end brings all of it
function viewOf(resumed: Row): ConversationView {
  // The server built into the Webapp, which stands in for a gateway that is down, projects `messages`
  const entries = parseTranscript(resumed['display_messages'] ?? resumed['messages'])
  const view: ConversationView = { ...emptyView, entries }
  if (resumed['running'] !== true) return view
  return {
    ...view,
    entries: [...entries, ...openCalls(resumed)],
    state: 'thinking',
    turn: 'running',
    approvals: openApprovals(resumed),
  }
}

// Hermes refuses to allow a list of jobs unless the answer names those it covers
function answerTo({ id, jobs }: Approval, choice: string, liveId: string | undefined): Row {
  const answer = { session_id: liveId, request_id: id, choice }
  if (jobs.length === 0 || choice === 'deny') return answer
  return { ...answer, include: jobs.map(({ index }) => index) }
}

/**
 * Reaches a profile's current session, without opening it yet.
 * @param profile - The profile's name.
 * @param gateway - The gateway.
 * @param sessions - Where the profiles' current sessions are recorded.
 * @returns The session.
 */
export function createProfileSession(
  profile: string,
  gateway: Gateway,
  sessions: CurrentSessions,
): ProfileSession {
  let liveId: string | undefined

  const resume = async (): Promise<ConversationView> => {
    liveId = undefined
    const storedId = await sessions.read(profile)
    if (storedId === undefined) return emptyView
    try {
      const params = { profile, session_id: storedId, display_projection: true }
      const resumed = record(await gateway.request('session.resume', params))
      const view = viewOf(resumed)
      liveId = idOf(resumed, 'session_id')
      return view
    } catch (error) {
      // The user deleted it in the normal chat
      if (isNotFound(error)) return emptyView
      throw error
    }
  }
  // The session is recorded before its first message, since Hermes' hooks look it up in that turn
  const create = async (): Promise<string> => {
    const created = record(await gateway.request('session.create', { profile }))
    await sessions.write(profile, idOf(created, 'stored_session_id'))
    return idOf(created, 'session_id')
  }
  const submit = async (text: string): Promise<void> => {
    liveId ??= await create()
    // `queued` makes a turn of its own of a message that arrives before the interrupted one has
    // ended, where Hermes would otherwise fold it into that one as a correction
    await gateway.request('prompt.submit', { session_id: liveId, text, queued: true })
  }

  return {
    owns: (event) => liveId !== undefined && event.session_id === liveId,
    isOpen: () => liveId !== undefined,
    resume,
    deliver: async (text, interrupting) => {
      try {
        if (interrupting) await gateway.request('session.interrupt', { session_id: liveId })
        await submit(text)
      } catch (error) {
        if (!isNotFound(error)) throw error
        await resume()
        await submit(text)
      }
    },
    interrupt: async () => {
      try {
        await gateway.request('session.interrupt', { session_id: liveId })
      } catch (error) {
        if (!isNotFound(error)) throw error
      }
    },
    answer: async (approval, choice) => {
      await gateway.request('approval.respond', answerTo(approval, choice, liveId))
    },
    leave: async () => {
      await sessions.write(profile, undefined)
      liveId = undefined
    },
  }
}
