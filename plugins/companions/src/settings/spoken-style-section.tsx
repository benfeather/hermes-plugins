import { ErrorMessage, StatusMessage } from '@hermes-plugins/ui'
import { useState } from 'react'
import type { ReactNode } from 'react'

import type { Section } from './section.ts'
import { useSpeechTools } from './speech-context.tsx'
import { useAttempt } from './use-attempt.ts'
import { useLoaded } from './use-loaded.ts'

function SpokenStyleSwitch({ startsOn }: { readonly startsOn: boolean }): ReactNode {
  const { profile, speechSettings } = useSpeechTools()
  const [isOn, setIsOn] = useState(startsOn)
  const { isRunning, error, run } = useAttempt()
  return (
    <>
      <label className="companions-switch">
        <input
          type="checkbox"
          role="switch"
          checked={isOn}
          disabled={isRunning}
          onChange={({ currentTarget }) => {
            const { checked } = currentTarget
            void run(async () => {
              await speechSettings.setSpokenStyle(profile, checked)
              setIsOn(checked)
            })
          }}
        />
        Ask for spoken-style replies
      </label>
      <p>
        Asks the agent for natural spoken English, without Markdown, lists or code. A change applies
        from the next conversation, and leaves this one as it is.
      </p>
      {error !== undefined && <ErrorMessage>{error}</ErrorMessage>}
    </>
  )
}

function SpokenStyleBody(): ReactNode {
  const { profile, speechSettings } = useSpeechTools()
  const { value, error } = useLoaded(speechSettings.readSpokenStyle, profile)
  if (error !== undefined) return <ErrorMessage>{error}</ErrorMessage>
  if (value === undefined) return <StatusMessage>Loading the style…</StatusMessage>
  return <SpokenStyleSwitch startsOn={value} />
}

/** Asks for replies that suit speech, or stops asking. */
export const spokenStyleSection: Section = { title: 'Spoken style', Body: SpokenStyleBody }
