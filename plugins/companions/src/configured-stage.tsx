import { useState } from 'react'
import type { ReactNode } from 'react'

import type { CompanionStore } from './companion-store.ts'
import { defaultCompanion } from './companion.ts'
import { ClipsProvider } from './settings/clips-context.tsx'
import { SettingsDrawer } from './settings/settings-drawer.tsx'
import { SpeechProvider } from './settings/speech-context.tsx'
import type { SpeechTools } from './settings/speech-context.tsx'
import type { Stage } from './stage/stage.ts'
import { StageView } from './stage-view.tsx'
import type { StageViewProps } from './stage-view.tsx'
import { useCompanion } from './use-companion.ts'

/**
 * The profile whose companion is on the stage, and where its settings are kept. Every other prop is the
 * stage's own.
 */
export interface ConfiguredStageProps extends Omit<
  StageViewProps,
  'companion' | 'backdrop' | 'clips'
> {
  /** Undefined until one is known. */
  readonly profile: string | undefined
  /** Whether none will be known, which leaves the default companion on the stage. */
  readonly isWithoutProfile: boolean
  readonly companions: CompanionStore
  readonly speechSettings: SpeechTools['speechSettings']
  readonly output: SpeechTools['output']
}

/**
 * The stage as a profile configured it, and the drawer that configures it.
 * @param props - The profile, the companions, and the stage's own props.
 * @returns The stage and the drawer.
 */
export function ConfiguredStage({
  profile,
  isWithoutProfile,
  companions,
  speechSettings,
  output,
  ...stage
}: ConfiguredStageProps): ReactNode {
  const configured = useCompanion(profile, companions)
  const [made, setMade] = useState<Stage>()
  return (
    <>
      <StageView
        {...stage}
        companion={isWithoutProfile ? defaultCompanion : configured.companion}
        backdrop={configured.backdrop}
        clips={configured.clips}
        onStage={setMade}
      />
      {profile !== undefined && (
        <SpeechProvider
          profile={profile}
          speechSettings={speechSettings}
          output={output}
          isBusy={stage.state !== 'idle'}
        >
          <ClipsProvider configured={configured} stage={made}>
            <SettingsDrawer key={profile} configured={configured} />
          </ClipsProvider>
        </SpeechProvider>
      )}
    </>
  )
}
