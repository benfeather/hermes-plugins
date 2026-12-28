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
import { AppConnectionRow } from './app-connection-row.tsx'
import type { AppConnectionProps } from './app-connection-row.tsx'
import { APP_CONNECTION_CLASS } from './app-connection-rules.ts'
import { verbOf } from './app-connection-words.ts'
import { isOver, restOf } from './app-connection.ts'
import type { AppConnection } from './app-connection.ts'
import { usePopupFocus } from './use-popup-focus.ts'
import { useSending } from './use-sending.ts'

function headingOf({ targets }: AppConnection): string {
  const [first] = targets
  if (first === undefined) return 'Which apps do you want to connect?'
  return `${verbOf(first)} ${targets.length === 1 ? first.title : 'these'}?`
}

function Apps({ appConnection, onReply }: AppConnectionProps): ReactNode {
  const { targets } = appConnection
  const { isSending, send } = useSending(onReply)
  return (
    <>
      <ul className="companions-app-connection-apps">
        {targets.map((target) => (
          <AppConnectionRow
            key={target.name}
            target={target}
            isAlone={targets.length === 1}
            onReply={onReply}
          />
        ))}
      </ul>
      {!isOver(targets) && (
        <DialogFooter className="companions-app-connection-buttons">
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
export function AppConnectionPopup({ appConnection, onReply }: AppConnectionProps): ReactNode {
  const { takeFocus, autoFocus } = usePopupFocus(appConnection.id)
  // A button that did its work goes, and the focus with it
  useEffect(() => {
    if (document.activeElement === document.body) takeFocus()
  })
  return (
    <Dialog open modal={false}>
      <DialogContent className={APP_CONNECTION_CLASS} showCloseButton={false} {...autoFocus}>
        <DialogHeader>
          <DialogTitle>{headingOf(appConnection)}</DialogTitle>
          <DialogDescription>The agent waits for your answer</DialogDescription>
        </DialogHeader>
        {appConnection.targets.length === 0 ? (
          <AppChoice suggested={appConnection.suggested} onReply={onReply} />
        ) : (
          <Apps appConnection={appConnection} onReply={onReply} />
        )}
      </DialogContent>
    </Dialog>
  )
}
