import type { Spectrum } from '../../src/speech/lip-sync.ts'
import type { Manner } from '../../src/speech/markers.ts'
import type { GestureListener, Speaker } from '../../src/speech/speaker.ts'
import type { Voice } from '../../src/speech/voice.ts'

/** Hermes' TTS and the browser's sound output, played by hand. A sound's audio is its own words. */
export interface FakeVoice {
  readonly voice: Voice
  readonly speaker: Speaker
  /** What the voice was asked to say, and for which profile, in order. */
  readonly asked: readonly (readonly [profile: string, sentence: string])[]
  /** What was heard from its start, in order. */
  readonly played: readonly string[]
  readonly playing: () => string | undefined
  /** Makes the oldest sentence that was asked for, or fails it. */
  readonly make: (error?: Error) => Promise<void>
  /** Plays the current sound to its end. */
  readonly end: () => Promise<void>
}

// Lets everything that waits on a settled promise run
async function settled(): Promise<void> {
  await new Promise((resolve) => {
    setImmediate(resolve)
  })
}

/**
 * Creates a voice in silence. It drops the Markdown marks of a sentence, as Hermes does, and has
 * nothing to say of one with no letters.
 * @param heard - What the speaker answers while a sound plays.
 * @returns The voice.
 */
export function fakeVoice(heard?: Spectrum): FakeVoice {
  const asked: (readonly [string, string])[] = []
  const waiting: ((error?: Error) => void)[] = []
  const played: string[] = []
  const listeners = new Set<GestureListener>()
  let current:
    | { readonly text: string; readonly manner: Manner | undefined; readonly end: () => void }
    | undefined
  const end = (): void => {
    current?.end()
    current = undefined
  }
  return {
    asked,
    played,
    playing: () => current?.text,
    make: async (error) => {
      waiting.shift()?.(error)
      await settled()
    },
    end: async () => {
      end()
      await settled()
    },
    voice: (profile, sentence) => {
      asked.push([profile, sentence])
      const spoken = /\p{L}/u.test(sentence) ? sentence.replaceAll('*', '') : ''
      const { promise, resolve, reject } = Promise.withResolvers<Awaited<ReturnType<Voice>>>()
      waiting.push((error) => {
        if (error === undefined) resolve({ spoken, audio: new TextEncoder().encode(spoken).buffer })
        else reject(error)
      })
      return promise
    },
    speaker: {
      unlock: () => {},
      load: (file) =>
        Promise.resolve((manner) => {
          const { promise, resolve } = Promise.withResolvers<void>()
          const text = new TextDecoder().decode(file)
          played.push(text)
          current = { text, manner, end: resolve }
          if (manner !== undefined && manner.gestures.length > 0)
            for (const listener of listeners) listener(manner.gestures)
          return promise
        }),
      stop: end,
      heard: () => (current === undefined ? undefined : heard),
      emotion: () => current?.manner?.emotion,
      followGestures: (listener) => {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
    },
  }
}
