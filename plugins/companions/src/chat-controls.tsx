import { ErrorMessage, IconButton, useStoredFlag } from '@hermes-plugins/ui'
import type { ReactNode } from 'react'

import { ApprovalPopup } from './approval-popup.tsx'
import { AppConnectionPopup } from './app-connection-popup.tsx'
import type { Conversation } from './conversation.ts'
import { QuestionPopup } from './question-popup.tsx'
import { Subtitle } from './subtitle.tsx'
import { TextBox } from './text-box.tsx'
import { TRANSCRIPT_ID, TranscriptPanel } from './transcript-panel.tsx'
import { isWaiting } from './turn.ts'
import type { ConversationView } from './turn.ts'

/** The conversation the controls drive, and what it shows. */
export interface ChatControlsProps {
  readonly conversation: Conversation
  readonly view: ConversationView
}

// One at a time, that of a permission first
function Popup({ conversation, view }: ChatControlsProps): ReactNode {
  const [approval] = view.approvals
  const [question] = view.questions
  const { appConnection } = view
  if (approval !== undefined) {
    return (
      <ApprovalPopup
        approval={approval}
        entries={view.entries}
        onAnswer={(choice) => {
          void conversation.answer(approval, choice)
        }}
      />
    )
  }
  if (question !== undefined) {
    return (
      <QuestionPopup
        question={question}
        onAnswer={(answer) => {
          void conversation.answerQuestion(question, answer)
        }}
      />
    )
  }
  if (appConnection === undefined) return null
  return (
    <AppConnectionPopup
      key={appConnection.id}
      appConnection={appConnection}
      onReply={(reply) => conversation.answerAppConnection(appConnection, reply)}
    />
  )
}

/**
 * The conversation over the stage: the transcript, the subtitle, the text box and their buttons.
 * @param props - The conversation and its view.
 * @returns The controls.
 */
export function ChatControls({ conversation, view }: ChatControlsProps): ReactNode {
  const [hidden, setHidden] = useStoredFlag('companions.transcript-hidden')
  return (
    <div className="companions-chat">
      <Popup conversation={conversation} view={view} />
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
          waiting={isWaiting(view)}
        />
      </div>
    </div>
  )
}
