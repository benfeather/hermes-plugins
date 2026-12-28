import type { GatewayEvent } from '@hermes/plugin-sdk'

import { parseApproval } from './approval.ts'
import type { Approval } from './approval.ts'
import type { State } from './companion.ts'
import { isOwnSubmission } from './own-turns.ts'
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
  /** Whether the turn in hand answers a message sent from this page, rather than from the normal chat. */
  readonly own: boolean
  /** Whether the next text continues the last entry, rather than starting one. */
  readonly open: boolean
  /** The tool calls that wait for the user's permission, oldest first. */
  readonly approvals: readonly Approval[]
}

/** A conversation with nothing said. */
export const emptyView: ConversationView = {
  entries: [],
  state: 'idle',
  reply: '',
  error: undefined,
  turn: 'none',
  own: false,
  open: false,
  approvals: [],
}

type Payload = NonNullable<GatewayEvent['payload']>
type Step = (view: ConversationView, payload: Payload) => ConversationView

/**
 * Takes back a request for permission, answered or not.
 * @param view - The conversation that may wait for it.
 * @param id - The request's ID.
 * @returns The conversation without it.
 */
export function withoutApproval(view: ConversationView, id: string): ConversationView {
  return { ...view, approvals: view.approvals.filter((approval) => approval.id !== id) }
}

function withToolsEnded(entries: readonly Entry[]): readonly Entry[] {
  return entries.map((entry) =>
    entry.role === 'tool' && entry.running ? { ...entry, running: false } : entry,
  )
}

function withText(view: ConversationView, text: string): ConversationView {
  const before = view.open ? view.entries.slice(0, -1) : view.entries
  return { ...view, entries: [...before, { role: 'agent', text }], reply: text, open: true }
}

const hearText: Step = (view, payload) => {
  const text = (view.open ? view.reply : '') + stringOf(payload, 'text')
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

const askApproval: Step = (view, payload) => {
  const approval = parseApproval(payload)
  if (approval === undefined) return view
  return { ...view, approvals: [...withoutApproval(view, approval.id).approvals, approval] }
}

function endTurn(view: ConversationView): ConversationView {
  const entries = withToolsEnded(view.entries)
  return { ...view, entries, state: 'idle', turn: 'none', open: false, approvals: [] }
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
  return endTurn(view.open || !delivered ? withText(view, text) : view)
}

// The server built into the Webapp names no submission, so there an awaited turn is the page's own
const startTurn: Step = (view, payload) => {
  const id = stringOf(payload, 'user_submission_id')
  const own = id === '' ? view.turn === 'awaited' : isOwnSubmission(id)
  return { ...view, state: 'thinking', turn: 'running', own }
}

const steps: Readonly<Record<string, Step>> = {
  'message.delta': hearText,
  'message.interim': hearInterim,
  'message.complete': complete,
  'tool.start': startTool,
  'tool.complete': endTool,
  'approval.request': askApproval,
}

/**
 * Moves a conversation on by one event of its session.
 * @param view - The conversation before the event.
 * @param event - The gateway's event.
 * @returns The conversation after it, or the same one when the event changes nothing.
 */
export function hear(view: ConversationView, event: GatewayEvent): ConversationView {
  const payload = event.payload ?? {}
  if (event.type === 'message.start') return startTurn(view, payload)
  if (event.type === 'error') {
    return { ...endTurn(view), error: stringOf(payload, 'message') || 'Hermes reported an error.' }
  }
  // Hermes withdraws a request whatever has become of its turn here
  if (event.type === 'approval.settled') {
    return withoutApproval(view, stringOf(payload, 'prompt_id'))
  }
  const heard = view.turn === 'running' || payload['status'] === 'error'
  return heard ? (steps[event.type]?.(view, payload) ?? view) : view
}

/**
 * Shows that the connection to Hermes was lost, whatever has become of the turn there.
 * @param view - The conversation when it was lost.
 * @returns The conversation, idle, with nothing for the user to answer.
 */
export function disconnect(view: ConversationView): ConversationView {
  const error = 'The connection to Hermes was lost. This conversation catches up once it is back.'
  return { ...endTurn(view), error }
}

/**
 * Adds the user's message, and awaits the turn it starts.
 * @param view - The conversation before the message.
 * @param said - The message's entry.
 * @returns The conversation, thinking.
 */
export function send(view: ConversationView, said: Entry): ConversationView {
  const entries = [...withToolsEnded(view.entries), said]
  return { ...emptyView, entries, state: 'thinking', turn: 'awaited', own: true }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Shows why a call did not reach Hermes, whose turn goes on.
 * @param view - The conversation when it failed.
 * @param error - What the call threw.
 * @returns The conversation, with the error's message.
 */
export function failWithinTurn(view: ConversationView, error: unknown): ConversationView {
  return { ...view, error: messageOf(error) }
}

/**
 * Shows why a call failed, and ends the turn in hand.
 * @param view - The conversation when it failed.
 * @param error - What the call threw.
 * @returns The conversation, idle, with the error's message. A tool call that waits still does.
 */
export function fail(view: ConversationView, error: unknown): ConversationView {
  return { ...endTurn(view), approvals: view.approvals, error: messageOf(error) }
}
