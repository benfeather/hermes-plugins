import type { ReactNode } from 'react'

const sentences = new Intl.Segmenter(undefined, { granularity: 'sentence' })

// What a reader follows while the text streams, and an empty string when there is none
function lastSentence(text: string): string {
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
