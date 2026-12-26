import { ErrorMessage, Picker } from '@hermes-plugins/ui'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'

import { ChatControls } from './chat-controls.tsx'
import { defaultCompanion } from './companion.ts'
import type { CurrentSessions } from './current-sessions.ts'
import { parseProfiles } from './profiles.ts'
import type { Gateway } from './session.ts'
import { StageView } from './stage-view.tsx'
import type { CreateStage } from './stage/stage.ts'
import { useConversation } from './use-conversation.ts'
import type { SpeechOutput } from './use-conversation.ts'

/** What the page draws its stage with, where it reads the user's profiles, and how it talks to them. */
export interface CompanionsPageProps {
  /** Resolves to Hermes' profile list, as its parsed JSON. */
  readonly listProfiles: () => Promise<unknown>
  readonly createStage: CreateStage
  readonly gateway: Gateway
  readonly sessions: CurrentSessions
  /** What the companion's replies are said aloud with. */
  readonly output: SpeechOutput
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
 * The Companions page: a picker of the user's profiles over a stage with the picked one's companion,
 * and a conversation with it.
 * @param props - The profile list, the stage, the gateway and the current sessions.
 * @returns The page.
 */
export function CompanionsPage({
  listProfiles,
  createStage,
  gateway,
  sessions,
  output,
}: CompanionsPageProps): ReactNode {
  const profiles = useProfiles(listProfiles)
  const [picked, setPicked] = useState<string>()
  const profile = picked ?? ('names' in profiles ? profiles.names[0] : undefined)
  const { conversation, view } = useConversation(profile, gateway, sessions, output)
  return (
    <div className="companions" data-state={view.state}>
      <StageView
        companion={defaultCompanion}
        createStage={createStage}
        state={view.state}
        heard={output.speaker.heard}
      />
      <div className="companions-picker">
        {'error' in profiles ? (
          <ErrorMessage>{profiles.error}</ErrorMessage>
        ) : (
          <Picker
            label="Profile"
            value={profile}
            choices={profiles.names.map((name) => ({ value: name, label: name }))}
            onChange={setPicked}
          />
        )}
      </div>
      {conversation !== undefined && <ChatControls conversation={conversation} view={view} />}
    </div>
  )
}
