import type { ReactNode } from 'react'

import type { CompanionStore } from './companion-store.ts'
import { defaultCompanion } from './companion.ts'
import type { State } from './companion.ts'
import { SettingsDrawer } from './settings/settings-drawer.tsx'
import { StageView } from './stage-view.tsx'
import type { CreateStage } from './stage/stage.ts'
import { useCompanion } from './use-companion.ts'

/** The profile whose companion is on the stage, where its settings are kept, and what draws it. */
export interface ConfiguredStageProps {
  /** Undefined until one is known. */
  readonly profile: string | undefined
  /** Whether none will be known, which leaves the default companion on the stage. */
  readonly isWithoutProfile: boolean
  readonly companions: CompanionStore
  readonly state: State
  readonly createStage: CreateStage
}

/**
 * The stage as a profile configured it, and the drawer that configures it.
 * @param props - The profile, the companions, the stage's state and what creates the stage.
 * @returns The stage and the drawer.
 */
export function ConfiguredStage({
  profile,
  isWithoutProfile,
  companions,
  state,
  createStage,
}: ConfiguredStageProps): ReactNode {
  const configured = useCompanion(profile, companions)
  return (
    <>
      <StageView
        companion={isWithoutProfile ? defaultCompanion : configured.companion}
        backdrop={configured.backdrop}
        createStage={createStage}
        state={state}
      />
      {profile !== undefined && <SettingsDrawer key={profile} configured={configured} />}
    </>
  )
}
