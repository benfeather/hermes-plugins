import { ErrorMessage, IconButton, useStoredFlag } from '@hermes-plugins/ui'
import type { ReactNode } from 'react'

import { ApprovalPopup } from './approval-popup.tsx'
import type { Conversation } from './conversation.ts'
import { Subtitle } from './subtitle.tsx'
import { TextBox } from './text-box.tsx'
import { TRANSCRIPT_ID, TranscriptPanel } from './transcript-panel.tsx'
import type { ConversationView } from './turn.ts'

/** The conversation the controls drive, and what it shows. */
export interface ChatControlsProps {
  readonly conversation: Conversation
  readonly view: ConversationView
}

/**
 * The conversation over the stage: the transcript, the subtitle, the text box and their buttons.
 * @param props - The conversation and its view.
 * @returns The controls.
 */
export function ChatControls({ conversation, view }: ChatControlsProps): ReactNode {
  const [hidden, setHidden] = useStoredFlag('companions.transcript-hidden')
  const [approval] = view.approvals
  return (
    <div className="companions-chat">
      {approval !== undefined && (
        <ApprovalPopup
          approval={approval}
          entries={view.entries}
          onAnswer={(choice) => {
            void conversation.answer(approval, choice)
          }}
        />
      )}
      <div className="companions-tools">
        <IconButton
          icon="add"
          label="New conversation"
          onClick={() => {
            void conversation.startNew()
          }}
        />
        <IconButton
          icon="comment-discussion"
          label="Transcript"
          expanded={!hidden}
          controls={TRANSCRIPT_ID}
          onClick={() => {
            setHidden(!hidden)
          }}
        />
      </div>
      {!hidden && <TranscriptPanel entries={view.entries} />}
      <div className="companions-foot">
        {view.error !== undefined && (
          <div className="companions-error companions-surface">
            <ErrorMessage>{view.error}</ErrorMessage>
          </div>
        )}
        <Subtitle reply={view.reply} />
        <TextBox
          conversation={conversation}
          thinking={view.state === 'thinking'}
          waiting={approval !== undefined}
        />
      </div>
    </div>
  )
}
