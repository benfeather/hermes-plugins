// Takes the markers out of a session's events before the conversation hears them, so that what is shown
// and what is said are the same text.
import type { GatewayEvent } from '@hermes/plugin-sdk'

import { stringOf } from '../transcript.ts'
import type { Entry } from '../transcript.ts'
import { readMarkers } from './markers.ts'
import type { Mark } from './markers.ts'

/** An event without markers, and those of the text that it adds to or ends. */
export interface UnmarkedEvent {
  readonly event: GatewayEvent
  readonly marks: readonly Mark[]
}

/** Reads the events of one session, in order. */
export interface MarkerStream {
  /**
   * Gives the events to hear in place of one from the gateway: none while a piece of the reply may be
   * the start of a marker, and what was held back before the event that ends the text.
   */
  readonly read: (event: GatewayEvent) => readonly UnmarkedEvent[]
  /** Drops the text in hand. */
  readonly reset: () => void
}

const TEXT_ENDS: ReadonlySet<string> = new Set([
  'message.interim',
  'message.complete',
  'tool.start',
  'error',
])

// An event that brings a text of its own, whole
function unmarkedWhole(event: GatewayEvent): UnmarkedEvent {
  const raw = stringOf(event.payload ?? {}, 'text')
  if (raw === '') return { event, marks: [] }
  const { text, marks } = readMarkers(raw, true)
  return { event: { ...event, payload: { ...event.payload, text } }, marks }
}

/**
 * Creates a stream with no text in hand.
 * @returns The stream.
 */
export function createMarkerStream(): MarkerStream {
  let raw = ''
  let given = 0
  const reset = (): void => {
    raw = ''
    given = 0
  }
  // The piece of the text in hand that was not given before
  const readOn = (event: GatewayEvent, ended: boolean): readonly UnmarkedEvent[] => {
    const { text, marks } = readMarkers(raw, ended)
    const piece = text.slice(given)
    given = text.length
    if (piece === '') return []
    const payload = { ...event.payload, text: piece }
    return [{ event: { ...event, type: 'message.delta', payload }, marks }]
  }
  return {
    read: (event) => {
      if (event.type === 'message.delta') {
        // A reply may open with blank lines, which the conversation drops
        raw = (raw + stringOf(event.payload ?? {}, 'text')).trimStart()
        return readOn(event, false)
      }
      if (event.type === 'message.start') reset()
      if (!TEXT_ENDS.has(event.type)) return [{ event, marks: [] }]
      const last = raw === '' ? [] : readOn({ ...event, payload: {} }, true)
      const whole = unmarkedWhole(event)
      // What was streamed is what is said, though the event may bring the text again
      const marks = raw === '' ? whole.marks : readMarkers(raw, true).marks
      reset()
      return [...last, { event: whole.event, marks }]
    },
    reset,
  }
}

/**
 * Takes the markers out of what the agent said in a transcript, which Hermes may have stored with them.
 * @param entries - The transcript.
 * @returns The transcript without markers, each entry that had none being the same object.
 */
export function withoutMarkers(entries: readonly Entry[]): readonly Entry[] {
  return entries.map((entry) => {
    if (entry.role !== 'agent') return entry
    const { text } = readMarkers(entry.text, true)
    return text === entry.text ? entry : { ...entry, text }
  })
}
