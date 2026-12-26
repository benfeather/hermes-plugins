import { Input } from '@hermes/plugin-sdk'
import { useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { useSpeechTools } from './speech-context.tsx'
import { useLoaded } from './use-loaded.ts'

/** The field's voice, and what keeps it. */
export interface VoiceFieldProps {
  readonly provider: string
  /** The voice it starts with, by its ID, or an empty string for the configured one. */
  readonly voice: string
  readonly onChange: (voice: string) => void
  /** Called when the user has finished with the field. */
  readonly onDone: () => void
}

/**
 * The field for a voice's ID, which suggests the provider's voices when it can list them.
 * @param props - The voice, and what keeps it.
 * @returns The field.
 */
export function VoiceField({ provider, voice, onChange, onDone }: VoiceFieldProps): ReactNode {
  const { profile, speechSettings } = useSpeechTools()
  const { value: voices = [] } = useLoaded(speechSettings.listVoices, profile)
  const id = useId()
  return (
    <>
      <Input
        aria-label="Voice"
        aria-describedby={`${id}-hint`}
        placeholder="Hermes’ configured voice"
        list={`${id}-voices`}
        value={voice}
        onChange={({ currentTarget }) => {
          onChange(currentTarget.value)
        }}
        onBlur={onDone}
        onKeyDown={({ key }) => {
          if (key === 'Enter') onDone()
        }}
      />
      <datalist id={`${id}-voices`}>
        {voices.map((listed) => (
          <option key={listed.id} value={listed.id}>
            {listed.label}
          </option>
        ))}
      </datalist>
      <p id={`${id}-hint`}>
        {voices.length > 0
          ? `Pick one of the ${voices.length} voices of ${provider}, or type a voice’s ID.`
          : `Type the ID of a voice of ${provider}.`}{' '}
        Empty is the voice Hermes is configured with.
      </p>
    </>
  )
}

/** The voice in the field, and the one the backend keeps. */
export interface VoiceDraft {
  readonly voice: string
  readonly setVoice: (voice: string) => void
  /** Keeps what the field holds. It resolves once it is kept, and rejects when it could not be. */
  readonly save: () => Promise<void>
}

/**
 * Follows a voice from the field to the backend.
 * @param kept - The voice the backend keeps now.
 * @param keep - Has the backend keep another.
 * @returns The voice in the field.
 */
export function useVoiceDraft(kept: string, keep: (voice: string) => Promise<void>): VoiceDraft {
  const [voice, setVoice] = useState(kept)
  // A press of the preview button also leaves the field, so two saves of one voice come at once
  const last = useRef<{ readonly voice?: string; readonly saved: Promise<void> }>({
    voice: kept,
    saved: Promise.resolve(),
  })
  return {
    voice,
    setVoice,
    save: async () => {
      const chosen = voice.trim()
      if (chosen !== last.current.voice) last.current = { voice: chosen, saved: keep(chosen) }
      const mine = last.current
      try {
        await mine.saved
      } catch (error) {
        // So the next try asks again
        if (last.current === mine) last.current = { saved: Promise.resolve() }
        throw error
      }
    },
  }
}
