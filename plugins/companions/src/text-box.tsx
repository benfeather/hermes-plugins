import { ErrorMessage, IconButton } from '@hermes-plugins/ui'
import { useEffect, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'

import type { Conversation } from './conversation.ts'
import { MicButton } from './mic-button.tsx'
import { ThinkingIndicator } from './thinking-indicator.tsx'
import { useTyping } from './use-typing.ts'

/** The conversation the text box speaks to, and whether it shows the agent thinking, or waiting. */
export interface TextBoxProps {
  readonly conversation: Conversation
  readonly thinking: boolean
  /** Whether the agent waits for the user's answer. */
  readonly waiting: boolean
}

function MicFailure({ why }: { readonly why: string }): ReactNode {
  return (
    <div className="companions-error companions-surface">
      <ErrorMessage>{why}</ErrorMessage>
    </div>
  )
}

/**
 * The box the user types a message in, or speaks it with the mic: Enter sends it, and Shift+Enter
 * starts a line. It gives back a message that was not taken.
 * @param props - The conversation, and whether the agent is thinking or waiting.
 * @returns The text box.
 */
export function TextBox({ conversation, thinking, waiting }: TextBoxProps): ReactNode {
  const [text, setText] = useState('')
  const [recording, setRecording] = useState(false)
  const [failure, setFailure] = useState<string>()
  const { typing, onType, onSent } = useTyping()
  const [sending, setSending] = useState(false)
  // A message on its way is still one the avatar listens to, until its turn starts
  const typed = typing || sending ? 'typing' : undefined
  const listening = recording ? 'recording' : typed
  useEffect(() => {
    conversation.listen(listening)
  }, [conversation, listening])

  const send = async (message: string): Promise<void> => {
    setSending(true)
    const taken = await conversation.send(message)
    setSending(false)
    if (!taken) setText((typedSince) => typedSince || message)
  }
  const sendTyped = (): void => {
    if (text.trim() === '') return
    setText('')
    setFailure(undefined)
    onSent()
    void send(text)
  }
  const onKeyDown = (event: KeyboardEvent): void => {
    // An input method's Enter picks a word
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    sendTyped()
  }
  return (
    <>
      {failure !== undefined && <MicFailure why={failure} />}
      <div className="companions-text-box companions-surface">
        <textarea
          aria-label="Message"
          placeholder={waiting ? 'Waiting for your answer…' : 'Say something…'}
          rows={1}
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            onType()
          }}
          onKeyDown={onKeyDown}
        />
        <ThinkingIndicator thinking={thinking} waiting={waiting} />
        <MicButton
          // Another profile's STT makes another transcript, so a recording ends with its profile
          key={conversation.profile}
          conversation={conversation}
          onSpoken={(spoken) => {
            void send(spoken)
          }}
          onFailure={setFailure}
          onRecording={setRecording}
        />
        <IconButton icon="send" label="Send" onClick={sendTyped} />
      </div>
    </>
  )
}
