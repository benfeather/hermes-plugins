import type { ReactNode } from 'react'

const sentences = new Intl.Segmenter(undefined, { granularity: 'sentence' })

/**
 * The sentence a text has reached, which is what a reader follows while it streams.
 * @param text - The text so far.
 * @returns Its last sentence, or an empty string when it has none.
 */
export function lastSentence(text: string): string {
  return [...sentences.segment(text.trimEnd())].at(-1)?.segment.trim() ?? ''
}

/**
 * The line over the stage that follows the reply.
 * @param props - The reply so far.
 * @returns The subtitle, or nothing before a reply.
 */
export function Subtitle({ reply }: { readonly reply: string }): ReactNode {
  const sentence = lastSentence(reply)
  return sentence !== '' && <p className="companions-subtitle companions-surface">{sentence}</p>
}
