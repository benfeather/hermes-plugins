import { ErrorMessage, StatusMessage } from '@hermes-plugins/ui'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { loadFile } from './backend.ts'
import { Backdrop } from './backdrop.tsx'
import type { Companion, State } from './companion.ts'
import type { Spectrum } from './speech/lip-sync.ts'
import type { Emotion } from './speech/markers.ts'
import type { CreateStage, Stage } from './stage/stage.ts'
import { useGestures } from './use-gestures.ts'
import type { GestureSource } from './use-gestures.ts'

/** The companion on the stage, what is behind it, what it is doing, and what draws it. */
export interface StageViewProps extends GestureSource {
  /** Undefined until it is known, which leaves the last one on the stage. */
  readonly companion: Companion | undefined
  /** The backdrop's path under the plugin's backend, or undefined for none. */
  readonly backdrop?: string | undefined
  readonly state: State
  readonly createStage: CreateStage
  /** Gives what is heard of the avatar's voice at this moment, for its mouth to follow. */
  readonly heard: () => Spectrum | undefined
  /** Gives the emotion of what is heard at this moment, for its face to follow. */
  readonly emotion: () => Emotion | undefined
  /** Told of the stage once it is made, for what plays on it. It must stay the same function. */
  readonly onStage?: (stage: Stage | undefined) => void
}

type Showing = 'loading' | 'shown' | { readonly error: string }

function useStage(createStage: CreateStage): {
  readonly container: React.RefObject<HTMLDivElement | null>
  readonly stage: Stage | undefined
} {
  const container = useRef<HTMLDivElement>(null)
  const [stage, setStage] = useState<Stage>()
  useEffect(() => {
    if (container.current === null) return undefined
    const created = createStage(container.current, loadFile)
    setStage(created)
    return () => {
      created.dispose()
    }
  }, [createStage])
  return { container, stage }
}

function useShowing(stage: Stage | undefined, companion: Companion | undefined): Showing {
  const [showing, setShowing] = useState<Showing>('loading')
  useEffect(() => {
    let current = true
    const show = async (on: Stage, next: Companion): Promise<void> => {
      setShowing('loading')
      let result: Showing = 'shown'
      try {
        await on.show(next)
      } catch (error) {
        result = { error: error instanceof Error ? error.message : String(error) }
      }
      if (current) setShowing(result)
    }
    if (stage !== undefined && companion !== undefined) void show(stage, companion)
    return () => {
      current = false
    }
  }, [stage, companion])
  return showing
}

// Has the avatar's mouth, face and body follow the reply as it is heard
function useReply(
  stage: Stage | undefined,
  { heard, emotion, ...gestures }: Pick<StageViewProps, 'heard' | 'emotion'> & GestureSource,
): void {
  useEffect(() => {
    stage?.followVoice(heard)
  }, [stage, heard])
  useEffect(() => {
    stage?.followEmotion(emotion)
  }, [stage, emotion])
  useGestures(stage, gestures)
}

/**
 * The stage, filling the page, with a status over it until its avatar shows.
 * @param props - The companion to show, its backdrop, its state, and what creates the stage.
 * @returns The stage.
 */
export function StageView({
  companion,
  backdrop,
  state,
  createStage,
  heard,
  emotion,
  followGestures,
  clips,
  onStage,
}: StageViewProps): ReactNode {
  const { container, stage } = useStage(createStage)
  const showing = useShowing(stage, companion)
  useReply(stage, { heard, emotion, followGestures, clips })
  useEffect(() => {
    stage?.setState(state)
  }, [stage, state])
  useEffect(() => {
    onStage?.(stage)
  }, [stage, onStage])
  return (
    <>
      <Backdrop path={backdrop} />
      <div ref={container} className="companions-stage" />
      <div className="companions-status">
        {showing === 'loading' && <StatusMessage>Loading the avatar…</StatusMessage>}
        {typeof showing === 'object' && <ErrorMessage>{showing.error}</ErrorMessage>}
      </div>
    </>
  )
}
