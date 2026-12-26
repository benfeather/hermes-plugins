import { IconButton } from '@hermes-plugins/ui'
import { useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'

import { ThinkingIndicator } from './thinking-indicator.tsx'

/** What the text box does with a message, and whether it shows the agent thinking. */
export interface TextBoxProps {
  /** Sends a message, and resolves to whether it was taken: the box gives back one that was not. */
  readonly onSend: (text: string) => Promise<boolean>
  readonly thinking: boolean
}

/**
 * The box the user types a message in: Enter sends it, and Shift+Enter starts a line.
 * @param props - What sending does, and whether the agent is thinking.
 * @returns The text box.
 */
export function TextBox({ onSend, thinking }: TextBoxProps): ReactNode {
  const [text, setText] = useState('')
  const send = async (): Promise<void> => {
    if (text.trim() === '') return
    setText('')
    const taken = await onSend(text)
    if (!taken) setText((typedSince) => typedSince || text)
  }
  const onKeyDown = (event: KeyboardEvent): void => {
    // An input method's Enter picks a word
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    void send()
  }
  return (
    <div className="companions-text-box companions-surface">
      <textarea
        aria-label="Message"
        placeholder="Say something…"
        rows={1}
        value={text}
        onChange={(event) => {
          setText(event.target.value)
        }}
        onKeyDown={onKeyDown}
      />
      <ThinkingIndicator thinking={thinking} />
      <IconButton
        icon="send"
        label="Send"
        onClick={() => {
          void send()
        }}
      />
    </div>
  )
}
