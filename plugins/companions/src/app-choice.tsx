import { Button, DialogFooter, Input } from '@hermes/plugin-sdk'
import { useState } from 'react'
import type { ReactNode } from 'react'

import { titleOf } from './app-connection.ts'
import { useSending } from './use-sending.ts'
import type { OnReply } from './use-sending.ts'

/** The apps the agent suggests, and what takes the user's reply. */
export interface AppChoiceProps {
  readonly suggested: readonly string[]
  readonly onReply: OnReply
}

/**
 * Asks which apps the user wants to connect. The Webapp's chat lists every app here. This hands the
 * agent the user's words instead, and it then asks to connect the apps they named.
 * @param props - The suggestions, and what takes the reply.
 * @returns The form.
 */
export function AppChoice({ suggested, onReply }: AppChoiceProps): ReactNode {
  const [typed, setTyped] = useState('')
  const { isSending, send } = useSending(onReply)
  const say = (words: string): void => {
    void send({ result: { said: words, settled_by: 'continue' } })
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (typed.trim() !== '' && !isSending) say(typed.trim())
      }}
    >
      {suggested.length > 0 && (
        <div role="group" aria-label="Suggested apps" className="companions-app-connection-head">
          {suggested.map((name) => (
            <Button
              key={name}
              type="button"
              size="sm"
              variant="secondary"
              disabled={isSending}
              onClick={() => {
                say(`Connect ${titleOf(name)}`)
              }}
            >
              {titleOf(name)}
            </Button>
          ))}
        </div>
      )}
      <Input
        aria-label="Apps to connect"
        placeholder="Name the apps…"
        value={typed}
        onChange={(event) => {
          setTyped(event.target.value)
        }}
      />
      <DialogFooter className="companions-app-connection-buttons">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isSending}
          onClick={() => {
            void send({ result: { settled_by: 'continue' } })
          }}
        >
          Skip
        </Button>
        <Button type="submit" size="sm" disabled={typed.trim() === '' || isSending}>
          Answer
        </Button>
      </DialogFooter>
    </form>
  )
}
