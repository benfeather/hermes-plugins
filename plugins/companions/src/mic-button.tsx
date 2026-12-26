import { IconButton } from '@hermes-plugins/ui'
import { useEffect } from 'react'
import type { ReactNode } from 'react'

import type { Conversation } from './conversation.ts'
import { useDictation } from './use-dictation.ts'
import type { Dictation, DictationOptions } from './use-dictation.ts'

/** The conversation the user speaks to, and who hears of the recording. */
export interface MicButtonProps extends Pick<DictationOptions, 'onSpoken' | 'onFailure'> {
  readonly conversation: Conversation
  /** Hears whether a recording is in hand, from its start until its words are sent. It keeps its identity. */
  readonly onRecording: (recording: boolean) => void
}

const looks: Readonly<
  Record<Dictation['status'], { readonly icon: string; readonly label: string }>
> = {
  idle: { icon: 'mic', label: 'Speak' },
  recording: { icon: 'debug-stop', label: 'Stop and send' },
  transcribing: { icon: 'ellipsis', label: 'Transcribing…' },
}

/**
 * The button that starts a recording, which ends the reply in hand, and that stops and sends it.
 * @param props - The conversation, and who hears of the recording.
 * @returns The button.
 */
export function MicButton({
  conversation,
  onSpoken,
  onFailure,
  onRecording,
}: MicButtonProps): ReactNode {
  const { status, press } = useDictation({
    profile: conversation.profile,
    onStart: () => {
      void conversation.interrupt()
    },
    onSpoken,
    onFailure,
  })
  useEffect(() => {
    onRecording(status !== 'idle')
    return () => {
      onRecording(false)
    }
  }, [status, onRecording])
  return (
    <span className="companions-mic" data-status={status}>
      <IconButton {...looks[status]} onClick={press} />
    </span>
  )
}
