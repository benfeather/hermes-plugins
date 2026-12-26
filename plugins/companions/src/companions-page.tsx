import { ErrorMessage, Picker } from '@hermes-plugins/ui'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'

import { defaultCompanion } from './companion.ts'
import { parseProfiles } from './profiles.ts'
import { StageView } from './stage-view.tsx'
import type { CreateStage } from './stage/stage.ts'

/** What the page draws its stage with, and where it reads the user's profiles. */
export interface CompanionsPageProps {
  /** Resolves to Hermes' profile list, as its parsed JSON. */
  readonly listProfiles: () => Promise<unknown>
  readonly createStage: CreateStage
}

type Profiles = { readonly names: readonly string[] } | { readonly error: string }

function useProfiles(listProfiles: () => Promise<unknown>): Profiles {
  const [profiles, setProfiles] = useState<Profiles>({ names: [] })
  useEffect(() => {
    let current = true
    const read = async (): Promise<void> => {
      let result: Profiles
      try {
        result = { names: parseProfiles(await listProfiles()) }
      } catch (error) {
        result = { error: error instanceof Error ? error.message : String(error) }
      }
      if (current) setProfiles(result)
    }
    void read()
    return () => {
      current = false
    }
  }, [listProfiles])
  return profiles
}

/**
 * The Companions page: a picker of the user's profiles over a stage with the picked one's companion.
 * @param props - The profile list and the stage.
 * @returns The page.
 */
export function CompanionsPage({ listProfiles, createStage }: CompanionsPageProps): ReactNode {
  const profiles = useProfiles(listProfiles)
  const [picked, setPicked] = useState<string>()
  return (
    <div className="companions">
      <StageView companion={defaultCompanion} createStage={createStage} />
      <div className="companions-picker">
        {'error' in profiles ? (
          <ErrorMessage>{profiles.error}</ErrorMessage>
        ) : (
          <Picker
            label="Profile"
            value={picked ?? profiles.names[0]}
            choices={profiles.names.map((name) => ({ value: name, label: name }))}
            onChange={setPicked}
          />
        )}
      </div>
    </div>
  )
}
