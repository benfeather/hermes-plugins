import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { CompanionSettings, CompanionStore, FileKind } from './companion-store.ts'
import { companionWith } from './companion.ts'
import type { Companion } from './companion.ts'

/** The companion a profile configured, and how to change it. */
export interface ConfiguredCompanion {
  /** What the stage shows. Undefined before any is known, then the last known one. */
  readonly companion: Companion | undefined
  /** The path of the backdrop behind it, if it has one. */
  readonly backdrop: string | undefined
  /** The profile's settings, once they are read. */
  readonly settings: CompanionSettings | undefined
  /** Why they could not be read. */
  readonly error: string | undefined
  /** Uploads a file of the companion's, or resets it with undefined. Rejects with why it was refused. */
  readonly setFile: (kind: FileKind, file: File | undefined) => Promise<void>
}

interface Known {
  readonly profile: string
  readonly settings?: CompanionSettings
  readonly error?: string
}

/**
 * Follows the settings of a profile's companion.
 * @param profile - The profile's name, or undefined while none is known.
 * @param store - Where the settings are kept.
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
      let result: Known
      try {
        result = { profile: from, settings: await store.read(from) }
      } catch (error) {
        result = { profile: from, error: error instanceof Error ? error.message : String(error) }
      }
      if (current) setKnown(result)
    }
    if (profile !== undefined) void read(profile)
    return () => {
      current = false
    }
  }, [profile, store])

  const setFile = useCallback(
    async (kind: FileKind, file: File | undefined): Promise<void> => {
      if (profile === undefined) return
      const settings = await store.setFile(profile, kind, file)
      if (shown.current === profile) setKnown({ profile, settings })
    },
    [profile, store],
  )

  const avatar = known?.settings?.avatar?.path
  const isKnown = known !== undefined
  const companion = useMemo(() => (isKnown ? companionWith(avatar) : undefined), [isKnown, avatar])
  const own = known?.profile === profile ? known : undefined
  return {
    companion,
    backdrop: known?.settings?.backdrop?.path,
    settings: own?.settings,
    error: own?.error,
    setFile,
  }
}
