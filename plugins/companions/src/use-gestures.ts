import { useEffect } from 'react'

import markerNames from '../dashboard/companions_backend/markers.json' with { type: 'json' }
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

const DEFAULT_GESTURES: ReadonlyMap<string, string> = new Map(
  Object.entries(markerNames.gestures).map(([name, clip]) => [name, `/defaults/clips/${clip}`]),
)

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
      if (path !== undefined) void Promise.allSettled([stage.playGesture(path)])
    })
  }, [stage, clips, followGestures])
}
