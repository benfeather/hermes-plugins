import { ErrorMessage, Picker } from '@hermes-plugins/ui'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'

import { ChatControls } from './chat-controls.tsx'
import type { CompanionStore } from './companion-store.ts'
import { ConfiguredStage } from './configured-stage.tsx'
import type { ConfiguredStageProps } from './configured-stage.tsx'
import type { CurrentSessions } from './current-sessions.ts'
import { parseProfiles } from './profiles.ts'
import type { WatchedGateway } from './connection.ts'
import type { CreateStage } from './stage/stage.ts'
import { useConversation } from './use-conversation.ts'
import type { SpeechOutput } from './use-conversation.ts'

/** What the page draws its stage with, where it reads the user's profiles, and how it talks to them. */
export interface CompanionsPageProps {
  /** Resolves to Hermes' profile list, as its parsed JSON. */
  readonly listProfiles: () => Promise<unknown>
  readonly createStage: CreateStage
  readonly gateway: WatchedGateway
  readonly sessions: CurrentSessions
  readonly companions: CompanionStore
  /** What the companion's replies are said aloud with. */
  readonly output: SpeechOutput
  readonly speechSettings: ConfiguredStageProps['speechSettings']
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
 * @param props - The profile list, the stage, the gateway, the current sessions and the companions.
 * @returns The page.
 */
export function CompanionsPage({
  listProfiles,
  createStage,
  gateway,
  sessions,
  companions,
  output,
  speechSettings,
}: CompanionsPageProps): ReactNode {
  const profiles = useProfiles(listProfiles)
  const [picked, setPicked] = useState<string>()
  const profile = picked ?? ('names' in profiles ? profiles.names[0] : undefined)
  const { conversation, view } = useConversation(profile, gateway, sessions, output)
  return (
    <div className="companions" data-state={view.state}>
      <ConfiguredStage
        profile={profile}
        isWithoutProfile={'error' in profiles}
        companions={companions}
        createStage={createStage}
        state={view.state}
        heard={output.speaker.heard}
        emotion={output.speaker.emotion}
        followGestures={output.speaker.followGestures}
        speechSettings={speechSettings}
        output={output}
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
