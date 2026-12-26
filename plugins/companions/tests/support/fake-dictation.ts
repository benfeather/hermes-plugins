import type { SurfaceDictation, useSurfaceDictation } from '@hermes/plugin-sdk'
import { act } from '@testing-library/react'
import { useEffect, useState } from 'react'

type Options = Parameters<typeof useSurfaceDictation>[0]

/** The browser's microphone, and Hermes' recorder and STT behind the SDK's hook, played by hand. */
export interface FakeDictation {
  /** Stands in for the SDK's hook. */
  readonly use: typeof useSurfaceDictation
  /** The profile whose recording is running, or undefined with the mic closed. */
  readonly recording: () => string | undefined
  /** Ends the transcription in hand with what Hermes heard, which is nothing for a silent recording. */
  readonly answer: (transcript: string) => void
  /** Ends the transcription in hand as Hermes does with no STT: it tells the page nothing. */
  readonly fail: () => void
}

function permit(state: PermissionState): void {
  const refusal = new DOMException('Permission denied', 'NotAllowedError')
  Object.defineProperty(navigator, 'permissions', {
    configurable: true,
    value: { query: () => Promise.resolve({ state: state === 'denied' ? 'prompt' : state }) },
  })
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: () =>
        state === 'denied' ? Promise.reject(refusal) : Promise.resolve({ getTracks: () => [] }),
    },
  })
}

/**
 * Creates a microphone nobody speaks into yet.
 * @param permission - What the user answers when the page asks for the microphone.
 * @returns The microphone and the recorder.
 */
export function fakeDictation(permission: 'granted' | 'denied' = 'granted'): FakeDictation {
  permit(permission)
  let recording: string | undefined
  let settle: ((transcript: string | undefined) => void) | undefined
  const end = (transcript: string | undefined): void => {
    act(() => {
      settle?.(transcript)
    })
    settle = undefined
  }
  return {
    recording: () => recording,
    answer: end,
    fail: () => {
      end(undefined)
    },
    use: ({ owner, onTranscriptAndSend }: Options): SurfaceDictation => {
      const [status, setStatus] = useState<SurfaceDictation['status']>('idle')
      useEffect(
        () => () => {
          recording = undefined
          settle = undefined
        },
        [],
      )
      return {
        status,
        dictate: () => {
          recording = owner.profile ?? ''
          setStatus('recording')
        },
        stopAndSend: () => {
          recording = undefined
          setStatus('transcribing')
          settle = (transcript) => {
            if (transcript !== undefined) onTranscriptAndSend(transcript)
            setStatus('idle')
          }
        },
      }
    },
  }
}
