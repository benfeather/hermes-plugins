import { readMarkers } from './speech/markers.ts'

/** What the user or the agent said. */
export interface Said {
  readonly role: 'user' | 'agent'
  readonly text: string
}

/** A tool the agent called. */
export interface ToolCall {
  readonly role: 'tool'
  readonly name: string
  /** The call's ID in the running turn, which its end names. Stored calls need none. */
  readonly id?: string
  readonly running: boolean
}

/** One entry of a conversation's transcript. */
export type Entry = Said | ToolCall

/** An object from the gateway, its fields not yet read. */
export type Row = Readonly<Record<string, unknown>>

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null
}

/**
 * A string field of a gateway message.
 * @param row - The message.
 * @param key - The field's name.
 * @returns The string, or an empty one when the field is absent or holds something else.
 */
export function stringOf(row: Row, key: string): string {
  const value = row[key]
  return typeof value === 'string' ? value : ''
}

// Hermes stores its own notices, such as a model switch, as rows of the user's with a display kind
const USERS_OWN_KINDS = new Set(['', 'skill_invocation'])

function wasInterrupted(row: Row): boolean {
  const metadata = row['display_metadata']
  return isRow(metadata) && metadata['interrupted'] === true
}

// An interruption may have cut a marker off at the end of what Hermes stored
function repliedIn(row: Row): string {
  const text = stringOf(row, 'text')
  return wasInterrupted(row) ? readMarkers(text, false).text : text
}

function entryOf(row: Row): Entry | undefined {
  const text = stringOf(row, 'text')
  const kind = stringOf(row, 'display_kind')
  switch (row['role']) {
    case 'user':
      return text.trim() === '' || !USERS_OWN_KINDS.has(kind) ? undefined : { role: 'user', text }
    case 'assistant': {
      const reply = repliedIn(row)
      return reply.trim() === '' || kind === 'hidden' ? undefined : { role: 'agent', text: reply }
    }
    case 'tool':
      return { role: 'tool', name: stringOf(row, 'name') || 'tool', running: false }
    default:
      return undefined
  }
}

/**
 * Reads a stored session's messages into transcript entries.
 * @param messages - The gateway's message list, in its display projection.
 * @returns The entries a reader sees, without Hermes' own notices.
 */
export function parseTranscript(messages: unknown): readonly Entry[] {
  if (!Array.isArray(messages)) throw new TypeError('Hermes sent no list of messages.')
  return messages
    .filter((message) => isRow(message))
    .map((row) => entryOf(row))
    .filter((entry) => entry !== undefined)
}
