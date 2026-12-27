// Hermes cleans each sentence of its Markdown before it speaks, but it sees one at a time: a mark and
// its closing half must reach it together, and a code block or a table must not reach it at all.
import type { Emotion, Manner, Mark, MarkedText } from './markers.ts'

/** A sentence to say, and how. */
export interface Sentence extends Manner {
  readonly text: string
}

interface Cut {
  readonly sentence: string
  readonly length: number
  readonly goesOn: boolean
}

const SHORTEST = 20
const LONGEST = 300
const LONGEST_FIRST = 120

const FENCE = /^[ \t]*(?<mark>`{3,}|~{3,})/u
const TABLE_ROW = /^[ \t]*\|/u
const PAUSES = /[,;:—]["')\]]*\s/gu
const SENTENCE_END = /(?:[.!?…]|\n)["'”’)\]*_~\s]*$/u
const CLOSING = /^(?:[*_~`"'”’)\]]+(?=\s|$)\s*)?/u
const CLOSING_SO_FAR = /^(?:[*_~`"'”’)\]]+(?=\s)\s*)?/u
const segmenter = new Intl.Segmenter(undefined, { granularity: 'sentence' })

function lineAt(text: string, start: number, ended: boolean): string | undefined {
  const end = text.indexOf('\n', start)
  if (end !== -1) return text.slice(start, end + 1)
  return ended ? text.slice(start) : undefined
}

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

function silentLength(text: string, ended: boolean): number | undefined {
  const mark = FENCE.exec(text)?.groups?.['mark']
  if (mark !== undefined) return fencedLength(text, mark, ended)
  if (TABLE_ROW.test(text)) return lineAt(text, 0, ended)?.length
  return !ended && /^[ \t]*(?:`{1,2}|~{1,2})?$/u.test(text) ? undefined : 0
}

function isWhole(text: string): boolean {
  const prose = text.replace(/^\s*[*+-]\s/u, '')
  const count = (mark: RegExp): number => prose.match(mark)?.length ?? 0
  const pairs = [/\*\*/gu, /(?<![\s*]|^)\*(?!\*)|(?<!\*)\*(?![\s*])/gu, /__/gu, /~~/gu, /`/gu]
  return pairs.every((mark) => count(mark) % 2 === 0) && count(/\[/gu) <= count(/\]/gu)
}

function shortened(text: string, longest: number): number {
  const head = text.slice(0, longest)
  const pause = [...head.matchAll(PAUSES)].at(-1)
  if (pause !== undefined && pause.index >= SHORTEST) return pause.index + pause[0].length
  const space = head.lastIndexOf(' ')
  return space > 0 ? space + 1 : longest
}

function closingLength(rest: string, complete: boolean): number {
  return (complete ? CLOSING : CLOSING_SO_FAR).exec(rest)?.[0].length ?? 0
}

function sentenceLength(
  line: string,
  complete: boolean,
  longest: number,
): Pick<Cut, 'length' | 'goesOn'> | undefined {
  let length = 0
  const segments = [...segmenter.segment(line)]
  for (const [index, { segment }] of segments.entries()) {
    if (index === segments.length - 1 && !complete) break
    length += segment.length
    length += closingLength(line.slice(length), complete)
    if (length > longest) break
    if (length === line.length || (length >= SHORTEST && isWhole(line.slice(0, length))))
      return { length, goesOn: false }
  }
  if (line.length <= longest) return undefined
  return { length: shortened(line, longest), goesOn: true }
}

function cutNext(text: string, first: boolean, ended: boolean): Cut | undefined {
  const blank = /^(?:[ \t]*\n)*/u.exec(text)?.[0].length ?? 0
  const rest = text.slice(blank)
  if (rest.trim() === '') return undefined
  const silent = silentLength(rest, ended)
  if (silent === undefined) return undefined
  if (silent > 0) return { sentence: '', length: blank + silent, goesOn: false }
  const line = lineAt(rest, 0, ended)
  const next = sentenceLength(line ?? rest, line !== undefined, first ? LONGEST_FIRST : LONGEST)
  if (next === undefined) return undefined
  const { length, goesOn } = next
  return { sentence: rest.slice(0, length).trim(), length: blank + length, goesOn }
}

function nextMarked({ text, marks }: MarkedText, from: number): number | undefined {
  const startsOne = ({ at }: Mark): boolean => {
    const before = text.slice(from, at)
    return SENTENCE_END.test(before) && /\p{L}/u.test(before) && isWhole(before)
  }
  return marks.find((mark) => mark.at > from && startsOne(mark))?.at
}

function emotionIn(marks: readonly Mark[], start: number, end: number): Emotion | undefined {
  return marks.find(({ at, emotion }) => emotion !== undefined && at >= start && at < end)?.emotion
}

function gesturesIn({ text, marks }: MarkedText, start: number, end: number): readonly string[] {
  return marks.flatMap(({ at, gesture }) => {
    const isIn = at >= start && (at < end || (at === end && end === text.length))
    return isIn && gesture !== undefined ? [gesture] : []
  })
}

/** Finds the sentences to say in a text that grows from call to call. */
export interface SentenceReader {
  /**
   * Reads on in the text, all of it so far, and gives the sentences not given before.
   * @param written - The text and its markers. The call after one with `ended` starts another.
   * @param ended - Whether the text is complete.
   * @param waiting - Whether the voice has nothing else to say, so the first sentence may be shorter.
   */
  readonly read: (written: MarkedText, ended: boolean, waiting: boolean) => readonly Sentence[]
  /** Drops the text in hand. */
  readonly reset: () => void
}

/**
 * Creates a reader at the start of a text.
 * @returns The reader.
 */
export function createSentenceReader(): SentenceReader {
  let at = 0
  let held: Emotion | undefined
  const reset = (): void => {
    at = 0
    held = undefined
  }
  return {
    read: (written, ended, waiting) => {
      const sentences: Sentence[] = []
      const cut = (): Cut | undefined => {
        const end = nextMarked(written, at)
        const rest = written.text.slice(at, end)
        return cutNext(rest, waiting && sentences.length === 0, ended || end !== undefined)
      }
      for (let next = cut(); next !== undefined; next = cut()) {
        const start = at
        at += next.length
        const emotion = held ?? emotionIn(written.marks, start, at)
        held = next.goesOn ? emotion : undefined
        const gestures = gesturesIn(written, start, at)
        if (next.sentence !== '') sentences.push({ text: next.sentence, emotion, gestures })
      }
      if (ended) reset()
      return sentences
    },
    reset,
  }
}
