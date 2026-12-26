import { useEffect } from 'react'

import type { Clip } from './clip-store.ts'
import type { Speaker } from './speech/speaker.ts'
import type { Stage } from './stage/stage.ts'

/** Which gestures the avatar is asked to play, and the clips their names stand for. */
export interface GestureSource {
  /** Tells of the gestures marked in each sentence as it starts to sound. */
  readonly followGestures: Speaker['followGestures']
  /** The profile's own clips. */
  readonly clips: readonly Clip[]
}

// The bundled gestures, by name. The backend's `prompt_section.py` offers the same names to the model
const DEFAULT_GESTURES: ReadonlyMap<string, string> = new Map([
  ['nod', '/defaults/clips/yes'],
  ['shake-head', '/defaults/clips/no'],
])

// The path of a gesture's clip, or undefined when the companion has none of that name. A default gesture
// is every companion's, until it has one of its own with the name
function pathOf(clips: readonly Clip[], name: string): string | undefined {
  const own = clips.find(({ use }) => 'gesture' in use && use.gesture === name)
  return own?.path ?? DEFAULT_GESTURES.get(name)
}

/**
 * Has the avatar play the first gesture its companion has of those marked in a sentence, as the sentence
 * starts to be heard.
 * @param stage - The stage the avatar is on, once there is one.
 * @param source - The marked gestures and the companion's clips.
 */
export function useGestures(
  stage: Stage | undefined,
  { followGestures, clips }: GestureSource,
): void {
  useEffect(() => {
    if (stage === undefined) return undefined
    return followGestures((names) => {
      const path = names.map((name) => pathOf(clips, name)).find((found) => found !== undefined)
      // A gesture whose clip does not load is left out: the reply is worth hearing without it
      if (path !== undefined) void Promise.allSettled([stage.playGesture(path)])
    })
  }, [stage, clips, followGestures])
}
