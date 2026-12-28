import type { MarkedText } from './markers.ts'
import { createSentenceReader } from './sentences.ts'
import type { Sentence } from './sentences.ts'
import type { Sound, Speaker } from './speaker.ts'
import type { Utterance } from './voice.ts'

/** Says a reply aloud, sentence by sentence, while it is still being written. */
export interface Speech {
  /**
   * Reads on in a text that grows from call to call, and says each new sentence after those before
   * it, in the manner its markers ask for. The call after one with `ended` starts another text.
   */
  readonly read: (written: MarkedText, ended: boolean) => void
  /** Stops the sound at once, and drops what is still to be said, and the last failure with it. */
  readonly stop: () => void
  /** The sentence that is being heard, or undefined in silence. */
  readonly sentence: () => string | undefined
  /** Whether something is still to be said. */
  readonly pending: () => boolean
  /** Why the voice failed. It says nothing more until `stop`. */
  readonly failure: () => Error | undefined
}

/** What a speech is said with. */
export interface SpeechParts {
  readonly say: (sentence: string) => Promise<Utterance>
  readonly speaker: Speaker
  /** Runs at each change of what the speech answers. */
  readonly onChange: () => void
}

interface Made {
  readonly spoken: string
  readonly play: Sound | undefined
}

interface Line extends Sentence {
  made?: Promise<Made>
  ready: boolean
}

const AHEAD = 2

async function make(line: Line, say: SpeechParts['say'], speaker: Speaker): Promise<Made> {
  const { spoken, audio } = await say(line.text)
  const play = audio.byteLength === 0 ? undefined : await speaker.load(audio)
  line.ready = true
  return { spoken, play }
}

interface Queue extends Pick<Speech, 'sentence' | 'failure' | 'stop'> {
  readonly add: (sentences: readonly Sentence[]) => void
  readonly isEmpty: () => boolean
}

function createQueue({ say, speaker, onChange }: SpeechParts): Queue {
  let lines: Line[] = []
  let sentence: string | undefined
  let failure: Error | undefined

  const makeAhead = (): void => {
    for (const line of lines.slice(0, AHEAD)) {
      if (line.made !== undefined) continue
      line.made = make(line, say, speaker)
      void Promise.allSettled([line.made])
    }
  }
  const sayNext = async (mine: Line[]): Promise<void> => {
    const line = mine[0]
    const made = await line?.made
    if (made === undefined || mine !== lines) return
    if (made.play !== undefined) {
      const ended = made.play(line)
      sentence = made.spoken
      onChange()
      await ended
      if (mine !== lines) return
    }
    mine.shift()
    makeAhead()
    if (mine[0]?.ready !== true) {
      sentence = undefined
      onChange()
    }
    await sayNext(mine)
  }
  const sayAll = async (mine: Line[]): Promise<void> => {
    try {
      await sayNext(mine)
    } catch (error) {
      if (mine !== lines) return
      lines = []
      sentence = undefined
      failure = error instanceof Error ? error : new Error(String(error))
      onChange()
    }
  }

  return {
    add: (sentences) => {
      const starts = lines.length === 0 && sentences.length > 0
      lines.push(...sentences.map((said) => ({ ...said, ready: false })))
      makeAhead()
      if (starts) void sayAll(lines)
    },
    stop: () => {
      lines = []
      sentence = undefined
      failure = undefined
      speaker.stop()
    },
    isEmpty: () => lines.length === 0,
    sentence: () => sentence,
    failure: () => failure,
  }
}

/**
 * Creates a speech with nothing to say.
 * @param parts - The voice, the speaker, and who hears of each change.
 * @returns The speech.
 */
export function createSpeech(parts: SpeechParts): Speech {
  const reader = createSentenceReader()
  const queue = createQueue(parts)
  return {
    read: (written, ended) => {
      const sentences = reader.read(written, ended, queue.isEmpty())
      if (queue.failure() === undefined) queue.add(sentences)
    },
    stop: () => {
      reader.reset()
      queue.stop()
    },
    pending: () => !queue.isEmpty(),
    sentence: queue.sentence,
    failure: queue.failure,
  }
}
