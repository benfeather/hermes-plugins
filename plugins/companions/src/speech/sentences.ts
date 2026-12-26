// Cuts a reply into the sentences to speak while it is still being written. Hermes cleans each one of
// its Markdown before it speaks, but it sees one at a time: a mark and its closing half must reach it
// together, and a code block or a table must not reach it at all.

/** What to say next from a text, and how much of the text that takes up. */
interface Cut {
  /** Empty when what comes next is a block that is not spoken. */
  readonly sentence: string
  readonly length: number
}

// Below this a sentence is joined to the next one, so that "Hi!" or "2." is not a call of its own
const SHORTEST = 20
// Past this a sentence is cut at a pause or between words, since the voice waits for all of it.
// Sooner for the first one, which the user is waiting for
const LONGEST = 300
const LONGEST_FIRST = 120

const FENCE = /^[ \t]*(?<mark>`{3,}|~{3,})/u
const TABLE_ROW = /^[ \t]*\|/u
const PAUSES = /[,;:—]["')\]]*\s/gu
const segmenter = new Intl.Segmenter(undefined, { granularity: 'sentence' })

// A line with its break, or undefined while it is still being written
function lineAt(text: string, start: number, ended: boolean): string | undefined {
  const end = text.indexOf('\n', start)
  if (end !== -1) return text.slice(start, end + 1)
  return ended ? text.slice(start) : undefined
}

// How long the code block that opens a text is, or undefined while it is still open
function fencedLength(text: string, mark: string, ended: boolean): number | undefined {
  let at = lineAt(text, 0, ended)?.length
  while (at !== undefined && at < text.length) {
    const line = lineAt(text, at, ended)
    if (line === undefined) return undefined
    at += line.length
    if (line.trim().startsWith(mark) && line.trim().replaceAll(mark.charAt(0), '') === '') return at
  }
  return ended ? text.length : undefined
}

// How many characters of a text are a block that is not spoken, or undefined while that is unknown
function silentLength(text: string, ended: boolean): number | undefined {
  const mark = FENCE.exec(text)?.groups?.['mark']
  if (mark !== undefined) return fencedLength(text, mark, ended)
  if (TABLE_ROW.test(text)) return lineAt(text, 0, ended)?.length
  // One or two marks may be the start of a fence
  return !ended && /^[ \t]*(?:`{1,2}|~{1,2})?$/u.test(text) ? undefined : 0
}

// Whether every mark that opens in a text closes in it
function isWhole(text: string): boolean {
  const prose = text.replace(/^\s*[*+-]\s/u, '')
  const count = (mark: RegExp): number => prose.match(mark)?.length ?? 0
  const pairs = [/\*\*/gu, /(?<![\s*]|^)\*(?!\*)|(?<!\*)\*(?![\s*])/gu, /__/gu, /~~/gu, /`/gu]
  return pairs.every((mark) => count(mark) % 2 === 0) && count(/\[/gu) <= count(/\]/gu)
}

// Where a sentence that is too long is cut: at its last pause, else between words
function shortened(text: string, longest: number): number {
  const head = text.slice(0, longest)
  const pause = [...head.matchAll(PAUSES)].at(-1)
  if (pause !== undefined && pause.index >= SHORTEST) return pause.index + pause[0].length
  const space = head.lastIndexOf(' ')
  return space > 0 ? space + 1 : longest
}

// How much of a paragraph's line is its next sentence, or undefined while that is unknown
function sentenceLength(line: string, complete: boolean, longest: number): number | undefined {
  let length = 0
  const segments = [...segmenter.segment(line)]
  for (const [index, { segment }] of segments.entries()) {
    // The one being written may go on
    if (index === segments.length - 1 && !complete) break
    length += segment.length
    // What closes a quote or a mark belongs to the sentence before it
    length += /^(?:[*_~`"'”’)\]]+(?=\s|$)\s*)?/u.exec(line.slice(length))?.[0].length ?? 0
    if (length > longest) break
    if (length === line.length || (length >= SHORTEST && isWhole(line.slice(0, length))))
      return length
  }
  return line.length > longest ? shortened(line, longest) : undefined
}

// The next sentence of what follows the last cut, or undefined when more must be written first
function cutNext(text: string, first: boolean, ended: boolean): Cut | undefined {
  const blank = /^(?:[ \t]*\n)*/u.exec(text)?.[0].length ?? 0
  const rest = text.slice(blank)
  if (rest.trim() === '') return undefined
  const silent = silentLength(rest, ended)
  if (silent === undefined) return undefined
  if (silent > 0) return { sentence: '', length: blank + silent }
  const line = lineAt(rest, 0, ended)
  const length = sentenceLength(line ?? rest, line !== undefined, first ? LONGEST_FIRST : LONGEST)
  if (length === undefined) return undefined
  return { sentence: rest.slice(0, length).trim(), length: blank + length }
}

/** Finds the sentences to say in a text that grows from call to call. */
export interface SentenceReader {
  /**
   * Reads on in the text, all of it so far, and gives the sentences not given before.
   * @param text - The text. The call after one with `ended` starts another.
   * @param ended - Whether the text is complete.
   * @param waiting - Whether the voice has nothing else to say, so the first sentence may be shorter.
   */
  readonly read: (text: string, ended: boolean, waiting: boolean) => readonly string[]
  /** Drops the text in hand. */
  readonly reset: () => void
}

/**
 * Creates a reader at the start of a text.
 * @returns The reader.
 */
export function createSentenceReader(): SentenceReader {
  let at = 0
  return {
    read: (text, ended, waiting) => {
      const sentences: string[] = []
      const cut = (): Cut | undefined =>
        cutNext(text.slice(at), waiting && sentences.length === 0, ended)
      for (let next = cut(); next !== undefined; next = cut()) {
        at += next.length
        if (next.sentence !== '') sentences.push(next.sentence)
      }
      if (ended) at = 0
      return sentences
    },
    reset: () => {
      at = 0
    },
  }
}
