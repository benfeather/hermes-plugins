import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@hermes/plugin-sdk'
import { useEffect } from 'react'
import type { ReactNode } from 'react'

import { AppChoice } from './app-choice.tsx'
import { ConnectionRow } from './connection-row.tsx'
import type { ConnectionProps } from './connection-row.tsx'
import { CONNECTION_CLASS } from './connection-rules.ts'
import { verbOf } from './connection-words.ts'
import { isOver, restOf } from './connection.ts'
import type { Connection } from './connection.ts'
import { usePopupFocus } from './use-popup-focus.ts'
import { useSending } from './use-sending.ts'

function headingOf({ targets }: Connection): string {
  const [first] = targets
  if (first === undefined) return 'Which apps do you want to connect?'
  return `${verbOf(first)} ${targets.length === 1 ? first.title : 'these'}?`
}

function Apps({ connection, onReply }: ConnectionProps): ReactNode {
  const { targets } = connection
  const { isSending, send } = useSending(onReply)
  return (
    <>
      <ul className="companions-connection-apps">
        {targets.map((target) => (
          <ConnectionRow
            key={target.name}
            target={target}
            isAlone={targets.length === 1}
            onReply={onReply}
          />
        ))}
      </ul>
      {!isOver(targets) && (
        <DialogFooter className="companions-connection-buttons">
          <Button
            size="sm"
            variant="outline"
            disabled={isSending}
            onClick={() => {
              void send({ result: restOf(targets) })
            }}
          >
            {targets.length === 1 ? 'Skip' : 'Skip the rest'}
          </Button>
        </DialogFooter>
      )}
    </>
  )
}

/**
 * The card over the stage that asks the user to connect the apps the agent needs, each with its state
 * and what they can do about it. The page behind it stays in use, so that they can also send a message
 * instead. It follows what Hermes reports until nothing is left to do.
 * @param props - The request, and what takes the user's replies.
 * @returns The card.
 */
export function ConnectionPopup({ connection, onReply }: ConnectionProps): ReactNode {
  const { takeFocus, autoFocus } = usePopupFocus(connection.id)
  // A button that did its work goes, and the focus with it
  useEffect(() => {
    if (document.activeElement === document.body) takeFocus()
  })
  return (
    <Dialog open modal={false}>
      <DialogContent className={CONNECTION_CLASS} showCloseButton={false} {...autoFocus}>
        <DialogHeader>
          <DialogTitle>{headingOf(connection)}</DialogTitle>
          <DialogDescription>The agent waits for your answer</DialogDescription>
        </DialogHeader>
        {connection.targets.length === 0 ? (
          <AppChoice suggested={connection.suggested} onReply={onReply} />
        ) : (
          <Apps connection={connection} onReply={onReply} />
        )}
      </DialogContent>
    </Dialog>
  )
}
