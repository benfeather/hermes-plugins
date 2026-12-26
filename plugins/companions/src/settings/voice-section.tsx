import { Button } from '@hermes/plugin-sdk'
import { ErrorMessage, StatusMessage } from '@hermes-plugins/ui'
import type { ReactNode } from 'react'

import type { Section } from './section.ts'
import { useSpeechTools } from './speech-context.tsx'
import type { VoiceSettings } from './speech-settings.ts'
import { useAttempt } from './use-attempt.ts'
import { useLoaded } from './use-loaded.ts'
import { usePreview } from './use-preview.ts'
import { useVoiceDraft, VoiceField } from './voice-field.tsx'

function VoiceControls({ settings }: { readonly settings: VoiceSettings }): ReactNode {
  const { provider, refusal } = settings
  const { profile, speechSettings, output, isBusy } = useSpeechTools()
  const canPick = provider !== undefined && refusal === undefined
  const { voice, setVoice, save } = useVoiceDraft(settings.voice ?? '', async (chosen) => {
    if (canPick) await speechSettings.chooseVoice(profile, provider, chosen)
  })
  const saving = useAttempt()
  const preview = useAttempt()
  const play = usePreview()
  const error = preview.error ?? saving.error
  return (
    <>
      {canPick ? (
        <VoiceField
          provider={provider}
          voice={voice}
          onChange={setVoice}
          onDone={() => {
            void saving.run(save)
          }}
        />
      ) : (
        <p>{refusal}</p>
      )}
      <div>
        <Button
          variant="outline"
          size="sm"
          disabled={isBusy || preview.isRunning}
          onClick={() => {
            // Within the click, which is when a browser allows sound
            output.speaker.unlock()
            void preview.run(async () => {
              await save()
              await play()
            })
          }}
        >
          Preview voice
        </Button>
      </div>
      {error !== undefined && <ErrorMessage>{error}</ErrorMessage>}
    </>
  )
}

function VoiceBody(): ReactNode {
  const { profile, speechSettings } = useSpeechTools()
  const { value, error } = useLoaded(speechSettings.readVoice, profile)
  if (error !== undefined) return <ErrorMessage>{error}</ErrorMessage>
  if (value === undefined) return <StatusMessage>Loading the voice…</StatusMessage>
  return <VoiceControls settings={value} />
}

/** Picks the voice the companion speaks in, and lets the user hear it. */
export const voiceSection: Section = { title: 'Voice', Body: VoiceBody }
