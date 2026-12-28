import { createContext, use, useMemo } from 'react'
import type { ReactNode } from 'react'

import type { SpeechOutput } from '../speech/spoken-view.ts'
import type { SpeechSettings } from './speech-settings.ts'

/** What the drawer's speech sections work with. */
export interface SpeechTools {
  readonly profile: string
  readonly speechSettings: SpeechSettings
  /** What the companion's replies are said aloud with, and a preview too. */
  readonly output: SpeechOutput
  /** Whether a turn is in hand, whose reply a preview would talk over. */
  readonly isBusy: boolean
}

const SpeechContext = createContext<SpeechTools | undefined>(undefined)

/**
 * Hands the settings drawer inside it what its speech sections work with.
 * @param props - The tools, and the drawer.
 * @returns The drawer.
 */
export function SpeechProvider({
  profile,
  speechSettings,
  output,
  isBusy,
  children,
}: SpeechTools & { readonly children: ReactNode }): ReactNode {
  const tools = useMemo(
    () => ({ profile, speechSettings, output, isBusy }),
    [profile, speechSettings, output, isBusy],
  )
  return <SpeechContext value={tools}>{children}</SpeechContext>
}

/**
 * Reads what a speech section works with.
 * @returns The tools of the provider around the drawer.
 */
export function useSpeechTools(): SpeechTools {
  const tools = use(SpeechContext)
  if (tools === undefined) throw new Error('A speech section needs a SpeechProvider around it.')
  return tools
}
