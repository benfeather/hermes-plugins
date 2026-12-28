import type { GatewayEvent } from '@hermes/plugin-sdk'

import { parseAppConnection } from './app-connection.ts'
import type { AppConnection } from './app-connection.ts'
import { parseApproval } from './approval.ts'
import type { Approval } from './approval.ts'
import type { State } from './companion.ts'
import { isOwnSubmission } from './own-turns.ts'
import { parseQuestion, QUESTION_TOOL } from './question.ts'
import type { Question } from './question.ts'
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
  /** The questions that wait for the user's answer, in the order they are asked. */
  readonly questions: readonly Question[]
  /** Whether the agent asks questions the page has yet to find: Hermes sends no event of a set. */
  readonly isMissingQuestions: boolean
  /** The apps the turn waits for the user to connect. */
  readonly appConnection: AppConnection | undefined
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
  questions: [],
  isMissingQuestions: false,
  appConnection: undefined,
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

/**
 * Adds the questions a turn waits on. One the page already shows is read afresh.
 * @param view - The conversation.
 * @param asked - The questions, none when they are still to be found.
 * @returns The conversation, waiting for their answers.
 */
export function withQuestions(
  view: ConversationView,
  asked: readonly Question[],
): ConversationView {
  if (asked.length === 0) return view
  const ids = new Set(asked.map(({ id }) => id))
  const others = view.questions.filter(({ id }) => !ids.has(id))
  return { ...view, questions: [...others, ...asked], isMissingQuestions: false }
}

/**
 * Takes back questions, answered or not.
 * @param view - The conversation that may wait for them.
 * @param id - The ID of one question, or of the request that asked it with others.
 * @returns The conversation without them.
 */
export function withoutQuestions(view: ConversationView, id: string): ConversationView {
  const questions = view.questions.filter((one) => one.id !== id && one.requestId !== id)
  return { ...view, questions }
}

/**
 * Takes back a request to connect apps, answered or not.
 * @param view - The conversation that may wait for it.
 * @param id - The request's ID.
 * @returns The conversation without it.
 */
export function withoutAppConnection(view: ConversationView, id: string): ConversationView {
  return view.appConnection?.id === id ? { ...view, appConnection: undefined } : view
}

/**
 * Says whether a conversation waits for the user.
 * @param view - The conversation.
 * @returns Whether a permission, an answer or the connection of an app is asked for.
 */
export function isWaiting({ approvals, questions, appConnection }: ConversationView): boolean {
  return approvals.length > 0 || questions.length > 0 || appConnection !== undefined
}

/**
 * Drops all that a turn waits on, as its end does.
 * @param view - The conversation.
 * @returns The conversation, waiting for nothing.
 */
export function withoutWaits(view: ConversationView): ConversationView {
  const { approvals, questions, isMissingQuestions, appConnection } = emptyView
  return { ...view, approvals, questions, isMissingQuestions, appConnection }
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

/**
 * Says whether an entry is a call that asks the user questions, and still runs.
 * @param entry - The entry.
 * @returns Whether it is.
 */
export function isQuestionCall(entry: Entry): boolean {
  return entry.role === 'tool' && entry.running && entry.name === QUESTION_TOOL
}

const startTool: Step = (view, payload) => {
  const id = stringOf(payload, 'tool_id')
  const name = stringOf(payload, 'name')
  const call: Entry = { role: 'tool', name, id, running: true }
  const isMissingQuestions = view.isMissingQuestions || name === QUESTION_TOOL
  const entries = [...view.entries, call]
  return { ...view, entries, state: 'thinking', open: false, isMissingQuestions }
}

const endTool: Step = (view, payload) => {
  const id = stringOf(payload, 'tool_id')
  const entries = view.entries.map((entry) =>
    entry.role === 'tool' && entry.id === id ? { ...entry, running: false } : entry,
  )
  const isAsking = entries.some((entry) => isQuestionCall(entry))
  return { ...view, entries, isMissingQuestions: view.isMissingQuestions && isAsking }
}

const askQuestion: Step = (view, payload) => {
  const question = parseQuestion(payload, Date.now())
  return question === undefined ? view : withQuestions(view, [question])
}

// What asked is over, so a call that is still running has nothing left to find
const withdrawSet: Step = (view, payload) => {
  if (payload['method'] !== QUESTION_TOOL) return view
  return { ...withoutQuestions(view, stringOf(payload, 'id')), isMissingQuestions: false }
}

const askApproval: Step = (view, payload) => {
  const approval = parseApproval(payload)
  if (approval === undefined) return view
  return { ...view, approvals: [...withoutApproval(view, approval.id).approvals, approval] }
}

const askToConnect: Step = (view, payload) => {
  const appConnection = parseAppConnection(payload)
  return appConnection === undefined ? view : { ...view, appConnection }
}

const moveAppConnection: Step = (view, payload) => {
  if (payload['settled'] === true) return withoutAppConnection(view, stringOf(payload, 'op_id'))
  const next = parseAppConnection(payload)
  const { appConnection } = view
  const isNewer = next?.id === appConnection?.id && Number(next?.seq) > Number(appConnection?.seq)
  return isNewer ? { ...view, appConnection: next } : view
}

function endTurn(view: ConversationView): ConversationView {
  const entries = withToolsEnded(view.entries)
  return { ...withoutWaits(view), entries, state: 'idle', turn: 'none', open: false }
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
  'clarify.request': askQuestion,
  'connection.request': askToConnect,
}

// Hermes withdraws or moves a request whatever has become of its turn here
const withdrawals: Readonly<Record<string, Step>> = {
  'approval.settled': (view, payload) => withoutApproval(view, stringOf(payload, 'prompt_id')),
  'clarify.settled': (view, payload) => withoutQuestions(view, stringOf(payload, 'prompt_id')),
  'request.cancel': withdrawSet,
  'connection.update': moveAppConnection,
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
  const withdraw = withdrawals[event.type]
  if (withdraw !== undefined) return withdraw(view, payload)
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
 * @returns The conversation, idle, with the error's message. What waits for the user still does.
 */
export function fail(view: ConversationView, error: unknown): ConversationView {
  const { approvals, questions, isMissingQuestions, appConnection } = view
  const waits = { approvals, questions, isMissingQuestions, appConnection }
  return { ...endTurn(view), ...waits, error: messageOf(error) }
}
