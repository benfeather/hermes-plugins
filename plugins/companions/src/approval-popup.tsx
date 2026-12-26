import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@hermes/plugin-sdk'
import { useEffect, useRef, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'

import { APPROVAL_CLASS } from './approval-rules.ts'
import type { Approval } from './approval.ts'
import type { Entry } from './transcript.ts'

/** The request the user answers, the conversation it stopped, and what takes the answer. */
export interface ApprovalPopupProps {
  readonly approval: Approval
  readonly entries: readonly Entry[]
  readonly onAnswer: (choice: string) => void
}

const LABELS: Readonly<Record<string, string>> = {
  once: 'Allow once',
  session: 'Allow for this session',
  always: 'Always allow',
  deny: 'Deny',
}

// The request does not name its tool. Calls that run side by side leave it open which of them asks
function toolOf(entries: readonly Entry[]): string {
  const running = entries.filter((entry) => entry.role === 'tool' && entry.running)
  const names = new Set(running.map((entry) => (entry.role === 'tool' ? entry.name : '')))
  return [...names].join(' or ') || 'a tool'
}

function variantOf(choice: string): 'default' | 'outline' | 'secondary' {
  if (choice === 'once') return 'default'
  return choice === 'deny' ? 'outline' : 'secondary'
}

function Details({ approval }: { readonly approval: Approval }): ReactNode {
  return (
    <>
      {approval.command !== '' && <pre>{approval.command}</pre>}
      {approval.jobs.length > 0 && (
        <ul>
          {approval.jobs.map(({ index, name, summary }) => (
            <li key={index}>
              {name}: {summary}
            </li>
          ))}
        </ul>
      )}
      {approval.facts.length > 0 && (
        <dl>
          {approval.facts.map(({ label, text }) => [
            <dt key={`${label}-label`}>{label}</dt>,
            <dd key={label}>{text}</dd>,
          ])}
        </dl>
      )}
    </>
  )
}

interface AnswersProps {
  readonly choices: readonly string[]
  /** Whether "Always allow" was pressed and waits for its second press. */
  readonly isConfirming: boolean
  readonly onPress: (event: MouseEvent, choice: string) => void
  readonly onBack: () => void
}

function Answers({ choices, isConfirming, onPress, onBack }: AnswersProps): ReactNode {
  if (isConfirming) {
    return (
      <DialogFooter className="companions-approval-answers">
        <Button
          size="sm"
          variant="default"
          onClick={(event) => {
            onPress(event, 'always')
          }}
        >
          Yes, always allow
        </Button>
        <Button size="sm" variant="outline" onClick={onBack}>
          Back
        </Button>
      </DialogFooter>
    )
  }
  return (
    <DialogFooter className="companions-approval-answers">
      {choices.map((choice) => (
        <Button
          key={choice}
          size="sm"
          variant={variantOf(choice)}
          onClick={(event) => {
            onPress(event, choice)
          }}
        >
          {LABELS[choice] ?? choice}
        </Button>
      ))}
    </DialogFooter>
  )
}

/**
 * The popup over the stage that asks for the user's permission to run a tool. The page behind it stays
 * in use, so that they can also send a message instead. It holds the focus itself as it opens, so a
 * key they were typing answers nothing. "Always allow" is saved beyond the conversation, so it is asked
 * a second time before it is sent, as the Webapp's own chat does.
 * @param props - The request, the conversation's entries, and what takes the answer.
 * @returns The popup.
 */
export function ApprovalPopup({ approval, entries, onAnswer }: ApprovalPopupProps): ReactNode {
  const box = useRef<HTMLElement>(null)
  const opener = useRef<Element>(null)
  const asked = useRef(approval.id)
  // The request whose "Always allow" waits for its second press, which no other request inherits
  const [confirmingFor, setConfirmingFor] = useState<string>()
  const isConfirming = confirmingFor === approval.id
  useEffect(() => {
    if (asked.current === approval.id) return
    asked.current = approval.id
    box.current?.focus()
  }, [approval.id])
  const answer = (event: MouseEvent, choice: string): void => {
    // The rest of a double click would answer the next request, or leave its answer in focus, unread
    if (event.detail > 1) box.current?.focus()
    else if (choice === 'always' && !isConfirming) setConfirmingFor(approval.id)
    else onAnswer(choice)
  }
  return (
    <Dialog open modal={false}>
      <DialogContent
        className={APPROVAL_CLASS}
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          opener.current = document.activeElement
          if (event.currentTarget instanceof HTMLElement) box.current = event.currentTarget
          box.current?.focus()
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          // The user may have moved on by themselves
          const lost = document.activeElement === document.body
          if (lost && opener.current instanceof HTMLElement) opener.current.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>Allow {toolOf(entries)} to run?</DialogTitle>
          <DialogDescription>{approval.description}</DialogDescription>
        </DialogHeader>
        <Details approval={approval} />
        {approval.choices.includes('always') && (
          <p className="companions-approval-note">
            {isConfirming
              ? 'Always allow calls like this? It is saved, and they will run without asking in every later conversation.'
              : '“Always allow” is saved, and covers calls like this in every later conversation.'}
          </p>
        )}
        <Answers
          choices={approval.choices}
          isConfirming={isConfirming}
          onPress={answer}
          onBack={() => {
            setConfirmingFor(undefined)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}
