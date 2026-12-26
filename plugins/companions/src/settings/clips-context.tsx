import { createContext, use, useMemo } from 'react'
import type { ReactNode } from 'react'

import type { Clip } from '../clip-store.ts'
import type { Stage } from '../stage/stage.ts'
import type { ConfiguredCompanion } from '../use-companion.ts'

/** What the drawer's clips section works with. */
export interface ClipTools {
  /** The profile's own clips. */
  readonly clips: readonly Clip[]
  readonly changeClips: ConfiguredCompanion['changeClips']
  /** Plays the clip at a path once on the stage. Rejects when it cannot be loaded. */
  readonly play: (path: string) => Promise<void>
}

const ClipsContext = createContext<ClipTools | undefined>(undefined)

/** The companion whose clips the section changes, and the stage it is on, once there is one. */
export interface ClipsProviderProps {
  readonly configured: ConfiguredCompanion
  readonly stage: Stage | undefined
  readonly children: ReactNode
}

/**
 * Hands the settings drawer inside it what its clips section works with.
 * @param props - The companion, the stage, and the drawer.
 * @returns The drawer.
 */
export function ClipsProvider({ configured, stage, children }: ClipsProviderProps): ReactNode {
  const { clips, changeClips } = configured
  const tools = useMemo(
    () => ({
      clips,
      changeClips,
      play: (path: string) => stage?.playGesture(path) ?? Promise.resolve(),
    }),
    [clips, changeClips, stage],
  )
  return <ClipsContext value={tools}>{children}</ClipsContext>
}

/**
 * Reads what the clips section works with.
 * @returns The tools of the provider around the drawer.
 */
export function useClipTools(): ClipTools {
  const tools = use(ClipsContext)
  if (tools === undefined) throw new Error('The clips section needs a ClipsProvider around it.')
  return tools
}
