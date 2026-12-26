import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { clipFor } from './clip-store.ts'
import type { Clip, ClipStore } from './clip-store.ts'
import type { CompanionSettings, CompanionStore, FileKind } from './companion-store.ts'
import { companionWith } from './companion.ts'
import type { Companion } from './companion.ts'

/** Asks the store for a change to a profile's clips, and gives the clips it then has. */
export type ClipChange = (store: ClipStore, profile: string) => Promise<readonly Clip[]>

/** The companion a profile configured, and how to change it. */
export interface ConfiguredCompanion {
  /** What the stage shows. Undefined before any is known, then the last known one. */
  readonly companion: Companion | undefined
  /** The path of the backdrop behind it, if it has one. */
  readonly backdrop: string | undefined
  /** The profile's settings, once they are read. */
  readonly settings: CompanionSettings | undefined
  /** The profile's own clips, none before they are read. */
  readonly clips: readonly Clip[]
  /** Why they could not be read. */
  readonly error: string | undefined
  /** Uploads a file of the companion's, or resets it with undefined. Rejects with why it was refused. */
  readonly setFile: (kind: FileKind, file: File | undefined) => Promise<void>
  /** Changes the profile's clips. Rejects with why the change was refused. */
  readonly changeClips: (change: ClipChange) => Promise<void>
}

interface Read {
  readonly settings: CompanionSettings
  readonly clips: readonly Clip[]
}

interface Known extends Partial<Read> {
  readonly profile: string
  readonly error?: string
}

const NO_CLIPS: readonly Clip[] = []

async function readFrom(store: CompanionStore, profile: string): Promise<Known> {
  try {
    const [settings, clips] = await Promise.all([store.read(profile), store.readClips(profile)])
    return { profile, settings, clips }
  } catch (error) {
    return { profile, error: error instanceof Error ? error.message : String(error) }
  }
}

// It stays the same companion while its files do, since the stage loads another one from scratch
function useShown(known: Known | undefined): Companion | undefined {
  const isKnown = known !== undefined
  const avatar = known?.settings?.avatar?.path
  const clips = known?.clips ?? NO_CLIPS
  const idle = clipFor(clips, 'idle')
  const listening = clipFor(clips, 'listening')
  const thinking = clipFor(clips, 'thinking')
  const talking = clipFor(clips, 'talking')
  return useMemo(
    () => (isKnown ? companionWith(avatar, { idle, listening, thinking, talking }) : undefined),
    [isKnown, avatar, idle, listening, thinking, talking],
  )
}

/**
 * Follows the settings and the clips of a profile's companion.
 * @param profile - The profile's name, or undefined while none is known.
 * @param store - Where they are kept.
 * @returns The companion. Until another profile's is read, the stage's part stays the last one's.
 */
export function useCompanion(
  profile: string | undefined,
  store: CompanionStore,
): ConfiguredCompanion {
  const [known, setKnown] = useState<Known>()
  // The profile on the page, which an upload may outlast
  const shown = useRef(profile)
  useEffect(() => {
    shown.current = profile
    let current = true
    const read = async (from: string): Promise<void> => {
      const result = await readFrom(store, from)
      if (current) setKnown(result)
    }
    if (profile !== undefined) void read(profile)
    return () => {
      current = false
    }
  }, [profile, store])

  // Two changes may be in hand at once, so each keeps what the other changed
  const keep = useCallback((from: string, changed: Partial<Read>): void => {
    if (shown.current === from)
      setKnown((last) => ({ ...(last?.profile === from && last), profile: from, ...changed }))
  }, [])

  const setFile = useCallback(
    async (kind: FileKind, file: File | undefined): Promise<void> => {
      if (profile === undefined) return
      keep(profile, { settings: await store.setFile(profile, kind, file) })
    },
    [profile, store, keep],
  )

  const changeClips = useCallback(
    async (change: ClipChange): Promise<void> => {
      if (profile === undefined) return
      keep(profile, { clips: await change(store, profile) })
    },
    [profile, store, keep],
  )

  const own = known?.profile === profile ? known : undefined
  return {
    companion: useShown(known),
    backdrop: known?.settings?.backdrop?.path,
    settings: own?.settings,
    clips: own?.clips ?? NO_CLIPS,
    error: own?.error,
    setFile,
    changeClips,
  }
}
