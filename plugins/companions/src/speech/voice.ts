import { callBackend } from '../backend.ts'
import type { Rest } from '../backend.ts'

/** A sentence as Hermes' TTS read it. */
export interface Utterance {
  /** The words that were said, without the Markdown marks around them. */
  readonly spoken: string
  /** The audio file. It is empty when the sentence had nothing to say, such as an emoji. */
  readonly audio: ArrayBuffer
}

/** Has a profile's configured voice say a sentence. It rejects with why it could not. */
export type Voice = (profile: string, sentence: string) => Promise<Utterance>

function bytesOf(base64: string): ArrayBuffer {
  return Uint8Array.from(atob(base64), (character) => character.codePointAt(0) ?? 0).buffer
}

function utteranceOf(data: unknown): Utterance {
  if (typeof data === 'object' && data !== null && 'spoken' in data && 'audio' in data) {
    const { spoken, audio } = data
    if (typeof spoken === 'string' && typeof audio === 'string') {
      return { spoken, audio: bytesOf(audio) }
    }
  }
  throw new TypeError('The backend sent malformed speech.')
}

// Why the backend refused, without the response around it: `ctx.rest` throws an error with its `body`
function reasonOf(error: unknown): unknown {
  if (!(error instanceof Error && 'body' in error && typeof error.body === 'string')) return error
  const detail = /^\{"detail":(?<text>"(?:[^"\\]|\\.)*")\}$/u.exec(error.body)?.groups?.['text']
  return detail === undefined ? error : new Error(String(JSON.parse(detail)), { cause: error })
}

/**
 * Reaches Hermes' TTS through the plugin's backend.
 * @param rest - The plugin's `ctx.rest`.
 * @returns The voice.
 */
export function createVoice(rest: Rest): Voice {
  return async (profile, sentence) => {
    const body = { companion: profile, text: sentence }
    try {
      return utteranceOf(await callBackend(rest, '/speech', { method: 'POST', body }))
    } catch (error) {
      throw reasonOf(error)
    }
  }
}
