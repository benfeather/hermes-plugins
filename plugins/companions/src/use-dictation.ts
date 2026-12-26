import { useSurfaceDictation } from '@hermes/plugin-sdk'
import type { SurfaceDictation } from '@hermes/plugin-sdk'
import { useEffect, useRef } from 'react'

import { isMicrophoneRefused } from './microphone.ts'

const REFUSED =
  'The microphone was refused. Allow it for this site in your browser, or type your message.'
const NOT_TRANSCRIBED =
  "Your speech could not be transcribed. Check speech-to-text in this profile's settings, or type your message."

/** Whose words are recorded, and what happens as they are. */
export interface DictationOptions {
  /** The profile whose STT settings make the transcript. */
  readonly profile: string
  /** Runs at the click that starts a recording, before the microphone opens. */
  readonly onStart: () => void
  /** Takes a transcript that has words in it. */
  readonly onSpoken: (text: string) => void
  /** Says why a recording came to nothing, and undefined once that is over. It keeps its identity. */
  readonly onFailure: (why: string | undefined) => void
}

/** Push-to-talk, as the mic button shows it. */
export interface Dictation {
  readonly status: SurfaceDictation['status']
  /** Starts a recording, or stops the one that runs and has it transcribed. */
  readonly press: () => void
}

/**
 * Records the user between two presses through the Webapp's own recorder, and has Hermes transcribe it.
 * Unmounting drops a recording.
 * @param options - The profile, and what a start, a transcript and a failure do.
 * @returns The dictation.
 */
export function useDictation({
  profile,
  onStart,
  onSpoken,
  onFailure,
}: DictationOptions): Dictation {
  const mounted = useRef(true)
  const asking = useRef(false)
  // The recorder answers a stop with a transcript, empty for silence, unless the transcription failed
  const unanswered = useRef(false)
  const hear = (text: string): void => {
    unanswered.current = false
    if (text.trim() !== '') onSpoken(text)
  }
  const { status, dictate, stopAndSend } = useSurfaceDictation({
    focusInput: () => {},
    onTranscript: hear,
    onTranscriptAndSend: hear,
    owner: { connectionId: null, profile },
  })

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      onFailure(undefined)
    }
  }, [onFailure])
  useEffect(() => {
    if (status !== 'idle' || !unanswered.current) return
    unanswered.current = false
    onFailure(NOT_TRANSCRIBED)
  }, [status, onFailure])

  const start = async (): Promise<void> => {
    asking.current = true
    const refused = await isMicrophoneRefused()
    asking.current = false
    if (!mounted.current) return
    if (refused) onFailure(REFUSED)
    else dictate()
  }
  const press = (): void => {
    if (status === 'recording') {
      unanswered.current = true
      stopAndSend()
    } else if (status === 'idle' && !asking.current) {
      onFailure(undefined)
      onStart()
      void start()
    }
  }
  return { status, press }
}
