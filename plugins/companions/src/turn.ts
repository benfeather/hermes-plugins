// How a conversation follows the gateway's events, as pure steps from one view of it to the next.
import type { GatewayEvent } from '@hermes/plugin-sdk'

import type { State } from './companion.ts'
import { stringOf } from './transcript.ts'
import type { Entry } from './transcript.ts'

/** A conversation as the page shows it. */
export interface ConversationView {
  readonly entries: readonly Entry[]
  readonly state: State
  /**
   * What the line over the stage shows of the reply since the user last sent something: here its
   * latest piece, all of it so far, or an empty string.
   */
  readonly reply: string
  readonly error: string | undefined
  /** `awaited` from a send until its turn starts: what the turn before it still says is dropped. */
  readonly turn: 'none' | 'awaited' | 'running'
  /** Whether the next text continues the last entry, rather than starting one. */
  readonly open: boolean
}

/** A conversation with nothing said. */
export const emptyView: ConversationView = {
  entries: [],
  state: 'idle',
  reply: '',
  error: undefined,
  turn: 'none',
  open: false,
}

type Payload = NonNullable<GatewayEvent['payload']>
type Step = (view: ConversationView, payload: Payload) => ConversationView

function withToolsEnded(entries: readonly Entry[]): readonly Entry[] {
  return entries.map((entry) =>
    entry.role === 'tool' && entry.running ? { ...entry, running: false } : entry,
  )
}

// The agent's text so far in the open entry, in full
function withText(view: ConversationView, text: string): ConversationView {
  const before = view.open ? view.entries.slice(0, -1) : view.entries
  return { ...view, entries: [...before, { role: 'agent', text }], reply: text, open: true }
}

const hearText: Step = (view, payload) => {
  const text = (view.open ? view.reply : '') + stringOf(payload, 'text')
  // A reply may open with blank lines, which are nothing to say yet
  return text.trim() === '' ? view : withText(view, text)
}

// Text beside a tool call, which ends its entry. Hermes streams it first, unless it says otherwise
const hearInterim: Step = (view, payload) => {
  const text = stringOf(payload, 'text')
  const unheard = payload['already_streamed'] !== true && !view.open && text.trim() !== ''
  return { ...(unheard ? withText(view, text) : view), open: false }
}

const startTool: Step = (view, payload) => {
  const id = stringOf(payload, 'tool_id')
  const call: Entry = { role: 'tool', name: stringOf(payload, 'name'), id, running: true }
  return { ...view, entries: [...view.entries, call], state: 'thinking', open: false }
}

const endTool: Step = (view, payload) => {
  const id = stringOf(payload, 'tool_id')
  const entries = view.entries.map((entry) =>
    entry.role === 'tool' && entry.id === id ? { ...entry, running: false } : entry,
  )
  return { ...view, entries }
}

function endTurn(view: ConversationView): ConversationView {
  const entries = withToolsEnded(view.entries)
  return { ...view, entries, state: 'idle', turn: 'none', open: false }
}

const complete: Step = (view, payload) => {
  const text = stringOf(payload, 'text')
  if (payload['status'] === 'error') {
    const error = stringOf(payload, 'error') || text || 'The reply failed.'
    return { ...endTurn(view), error }
  }
  // An interrupted turn's text may be Hermes' account of the interruption
  if (payload['status'] === 'interrupted' || text.trim() === '') return endTurn(view)
  const delivered = payload['response_previewed'] === true || payload['response_reused'] === true
  // The stored reply is this text, which a plugin may have rewritten since it streamed
  return endTurn(view.open || !delivered ? withText(view, text) : view)
}

const steps: Readonly<Record<string, Step>> = {
  'message.delta': hearText,
  'message.interim': hearInterim,
  'message.complete': complete,
  'tool.start': startTool,
  'tool.complete': endTool,
}

/**
 * Moves a conversation on by one event of its session.
 * @param view - The conversation before the event.
 * @param event - The gateway's event.
 * @returns The conversation after it, or the same one when the event changes nothing.
 */
export function hear(view: ConversationView, event: GatewayEvent): ConversationView {
  const payload = event.payload ?? {}
  if (event.type === 'message.start') return { ...view, state: 'thinking', turn: 'running' }
  if (event.type === 'error') {
    return { ...endTurn(view), error: stringOf(payload, 'message') || 'Hermes reported an error.' }
  }
  // A turn can fail before it starts, so only a failure is heard while one is awaited
  const heard = view.turn === 'running' || payload['status'] === 'error'
  return heard ? (steps[event.type]?.(view, payload) ?? view) : view
}

/**
 * Adds the user's message, and awaits the turn it starts.
 * @param view - The conversation before the message.
 * @param said - The message's entry.
 * @returns The conversation, thinking.
 */
export function send(view: ConversationView, said: Entry): ConversationView {
  const entries = [...withToolsEnded(view.entries), said]
  return { ...emptyView, entries, state: 'thinking', turn: 'awaited' }
}

/**
 * Shows why a call failed.
 * @param view - The conversation when it failed.
 * @param error - What the call threw.
 * @returns The conversation, idle, with the error's message.
 */
export function fail(view: ConversationView, error: unknown): ConversationView {
  const message = error instanceof Error ? error.message : String(error)
  return { ...endTurn(view), error: message }
}
