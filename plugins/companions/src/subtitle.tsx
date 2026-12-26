import type { ReactNode } from 'react'

/**
 * The line over the stage that shows what the companion is saying.
 * @param props - The sentence, or an empty string in silence.
 * @returns The subtitle, or nothing in silence.
 */
export function Subtitle({ reply }: { readonly reply: string }): ReactNode {
  return reply !== '' && <p className="companions-subtitle companions-surface">{reply}</p>
}
