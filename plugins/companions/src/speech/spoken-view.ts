import type { GatewayEvent } from '@hermes/plugin-sdk'

import { emptyView, hear, isWaiting } from '../turn.ts'
import type { ConversationView } from '../turn.ts'
import { createMarkerStream, withoutMarkers } from './marker-stream.ts'
import type { UnmarkedEvent } from './marker-stream.ts'
import type { MarkedText } from './markers.ts'
import type { Speaker } from './speaker.ts'
import { createSpeech } from './speech.ts'
import type { Speech } from './speech.ts'
import type { Voice } from './voice.ts'

/** What replies are said aloud with. */
export interface SpeechOutput {
  readonly voice: Voice
  readonly speaker: Speaker
}

/** How the user is addressing the avatar. */
export type Address = 'recording' | 'typing'

/** What a conversation shows, whose replies are said aloud as they arrive. */
export interface SpokenView {
  /** The conversation as its text tells it. */
  readonly written: () => ConversationView
  /**
   * The conversation as the user meets it: the avatar talks while the reply is heard, and the line over
   * the stage is the sentence that sounds. A failed voice is an error, and leaves the line to follow
   * the text.
   */
  readonly shown: () => ConversationView
  /** Shows another view, such as a stored conversation's, whose replies may still hold markers. */
  readonly show: (written: ConversationView) => void
  /**
   * Moves on by an event of the conversation's session, and says what it added to the reply. The
   * reply's markers are neither shown nor said.
   */
  readonly hear: (event: GatewayEvent) => void
  /** Says a question the agent asks, after what is being said, unless the user stopped the sound. */
  readonly say: (question: string) => void
  /** Stops saying what the user has answered. What the turn says next is heard. */
  readonly hush: () => void
  /** Stops the sound at once, and says nothing more before the next turn starts. */
  readonly silence: () => void
  /**
   * Puts the avatar in `listening` while the user addresses it: always for a recording, during which
   * nothing sounds, and only when it would be idle for typing.
   */
  readonly listen: (address: Address | undefined) => void
}

const segmenter = new Intl.Segmenter(undefined, { granularity: 'sentence' })

function lastSentence(text: string): string {
  return [...segmenter.segment(text.trimEnd())].at(-1)?.segment.trim() ?? ''
}

function textAdded(
  before: ConversationView,
  after: ConversationView,
  marks: UnmarkedEvent['marks'],
): readonly [written: MarkedText, ended: boolean] | undefined {
  if (after.open) return [{ text: after.reply, marks }, false]
  if (before.open) return [{ text: before.reply, marks }, true]
  // Text that did not stream arrives whole, as an entry of its own
  const added =
    after.entries.length > before.entries.length && after.entries.at(-1)?.role === 'agent'
  return added ? [{ text: after.reply, marks }, true] : undefined
}

function shownOf(
  written: ConversationView,
  speech: Speech,
  address: Address | undefined,
): ConversationView {
  const sentence = speech.sentence()
  const failure = speech.failure()
  const unheard = speech.pending() && written.state === 'idle' ? 'thinking' : written.state
  const spoken = sentence === undefined ? unheard : 'talking'
  const state = isWaiting(written) ? 'thinking' : spoken
  const listens = address === 'recording' || (address === 'typing' && state === 'idle')
  return {
    ...written,
    state: listens ? 'listening' : state,
    reply: failure === undefined ? (sentence ?? '') : lastSentence(written.reply),
    error: written.error ?? failure?.message,
  }
}

function questionsAloud(
  speech: Speech,
  isSilenced: () => boolean,
  refresh: () => void,
): Pick<SpokenView, 'say' | 'hush'> {
  return {
    say: (question) => {
      if (!isSilenced()) speech.read({ text: question, marks: [] }, true)
    },
    hush: () => {
      speech.stop()
      refresh()
    },
  }
}

/**
 * Creates the view of a conversation with nothing said.
 * @param profile - The profile whose voice says the replies.
 * @param output - The voice and the speaker.
 * @param onChange - Runs at each change of what is shown.
 * @returns The view.
 */
export function createSpokenView(
  profile: string,
  { voice, speaker }: SpeechOutput,
  onChange: () => void,
): SpokenView {
  let written = emptyView
  let shown = emptyView
  let silenced = false
  let address: Address | undefined

  const refresh = (): void => {
    shown = shownOf(written, speech, address)
    onChange()
  }
  const speech = createSpeech({
    say: (sentence) => voice(profile, sentence),
    speaker,
    onChange: refresh,
  })
  const markers = createMarkerStream()
  const sayAdded = ({ event, marks }: UnmarkedEvent, before: ConversationView): void => {
    if (event.type === 'message.start') {
      // The microphone would hear a turn that starts during a recording, such as the normal chat's
      silenced = address === 'recording'
      if (speech.failure() !== undefined) speech.stop()
    }
    // The normal chat can interrupt the turn too
    if (event.payload?.['status'] === 'interrupted') speech.stop()
    else if (!silenced) {
      const added = textAdded(before, written, marks)
      if (added !== undefined) speech.read(...added)
    }
  }

  const silence = (): void => {
    silenced = true
    speech.stop()
    refresh()
  }

  return {
    written: () => written,
    shown: () => shown,
    show: (next) => {
      written = { ...next, entries: withoutMarkers(next.entries) }
      if (!next.open) markers.reset()
      refresh()
    },
    hear: (event) => {
      for (const unmarked of markers.read(event)) {
        const before = written
        written = hear(before, unmarked.event)
        sayAdded(unmarked, before)
      }
      refresh()
    },
    ...questionsAloud(speech, () => silenced, refresh),
    silence,
    listen: (next) => {
      address = next
      if (address === 'recording') silence()
      else refresh()
    },
  }
}
