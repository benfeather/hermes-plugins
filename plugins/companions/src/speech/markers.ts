// Reads the markers a reply carries, written `[kind:name]`: `[face:happy] It works.`
//
// Hermes' TTS normalisation (`prepare_spoken_text`) and Markdown both leave that form alone: brackets
// make a link only with a `(` or a definition after them, and a colon between two letters is neither
// spaced out nor read as a pause. Hermes' own `::name` directives lose the space before them there. The
// kind in front sets a marker apart from the brackets of prose and code. One that follows a letter or a
// digit is code that takes a slice, one in backticks is quoted, and one before a `(` is a link: all
// three are text.
//
// The backend's `markers.py` takes the same markers out of the stored reply. Both read their names from
// the backend's `markers.json`, whose emotions are keys because TypeScript gives those a type of their own.
import markerNames from '../../dashboard/companions_backend/markers.json' with { type: 'json' }

/** A face expression held while a sentence is spoken. */
export type Emotion = keyof typeof markerNames.emotions

function isEmotion(name: string): name is Emotion {
  return Object.hasOwn(markerNames.emotions, name)
}

/** The emotions a marker can name, which are VRM's expression presets. A face without one is neutral. */
export const EMOTIONS: readonly Emotion[] = Object.keys(markerNames.emotions).filter((name) =>
  isEmotion(name),
)

/** What a marker says, and where the text it stood before starts. */
export interface Mark {
  readonly at: number
  readonly emotion?: Emotion
  /** A gesture's name, which the companion may not have. */
  readonly gesture?: string
}

/** How a sentence is said: what its markers ask of the avatar while it is heard. */
export interface Manner {
  /** What the face shows, or undefined for neutral. */
  readonly emotion: Emotion | undefined
  /** The names of the gestures marked in it, in order. */
  readonly gestures: readonly string[]
}

/** A text without its markers, and those of them that say something. */
export interface MarkedText {
  readonly text: string
  readonly marks: readonly Mark[]
}

const KINDS: Readonly<Record<string, (name: string) => Omit<Mark, 'at'> | undefined>> = {
  face: (name) => (isEmotion(name) ? { emotion: name } : undefined),
  gesture: (gesture) => ({ gesture }),
}

const MARKER = new RegExp(
  String.raw`(?<![\p{L}\p{N}_\x60])\[(?<kind>${Object.keys(KINDS).join('|')}): ?(?<name>[\w\-]{1,${markerNames.nameLimit}})\](?![\(\x60])(?<space>\s*)`,
  'giu',
)
const UNFINISHED = new RegExp(
  String.raw`\[[a-z]{0,8}(?:: ?[\w\-]{0,${markerNames.nameLimit}}(?:\]\s*)?)?$`,
  'iu',
)

function spaceLeft(before: string, space: string): string {
  if (before === '') return ''
  if (before.endsWith('\n')) return space.replace(/^[ \t]*\n?/u, '')
  return /\s$/u.test(before) ? space.replace(/^[ \t]*/u, '') : space
}

/**
 * Takes the markers out of a reply.
 * @param raw - The reply so far, as the model wrote it.
 * @param ended - Whether that is all of it. Until then, an end that may be part of a marker is left out.
 * @returns The text, which only grows as the reply does, and its markers.
 */
export function readMarkers(raw: string, ended: boolean): MarkedText {
  const known = ended ? raw : raw.replace(UNFINISHED, '')
  const marks: Mark[] = []
  let text = ''
  let at = 0
  for (const { index, 0: marker, groups } of known.matchAll(MARKER)) {
    text += known.slice(at, index)
    text += spaceLeft(text, groups?.['space'] ?? '')
    at = index + marker.length
    const said = KINDS[groups?.['kind']?.toLowerCase() ?? '']?.(
      groups?.['name']?.toLowerCase() ?? '',
    )
    if (said !== undefined) marks.push({ at: text.length, ...said })
  }
  return { text: text + known.slice(at), marks }
}
