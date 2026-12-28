import { Button, Input } from '@hermes/plugin-sdk'
import { useState } from 'react'
import type { ReactNode } from 'react'

import { progressOf } from './app-connection-words.ts'
import { approve, stepOf } from './app-connection.ts'
import type { AppConnection, AppConnectionField, AppConnectionTarget } from './app-connection.ts'
import { useSending } from './use-sending.ts'
import type { OnReply } from './use-sending.ts'

/** A request to connect apps, and what takes the user's replies. */
export interface AppConnectionProps {
  readonly appConnection: AppConnection
  readonly onReply: OnReply
}

/** One app of the request, and what takes the user's replies. */
export interface AppConnectionRowProps {
  readonly target: AppConnectionTarget
  /** Whether it is the only one, which the card's own button skips. */
  readonly isAlone: boolean
  readonly onReply: OnReply
}

interface FieldsProps {
  readonly fields: readonly AppConnectionField[]
  readonly values: Readonly<Record<string, string>>
  readonly onChange: (name: string, value: string) => void
}

function Fields({ fields, values, onChange }: FieldsProps): ReactNode {
  return fields.map(({ name, label, secret }) => (
    <label key={name}>
      {label}
      <Input
        type={secret ? 'password' : 'text'}
        autoComplete="off"
        value={values[name] ?? ''}
        onChange={(event) => {
          onChange(name, event.target.value)
        }}
      />
    </label>
  ))
}

function Facts({ facts }: Pick<AppConnectionTarget, 'facts'>): ReactNode {
  if (facts.length === 0) return null
  return (
    <dl>
      {facts.map(({ label, text }) => [
        <dt key={`${label}-label`}>{label}</dt>,
        <dd key={label}>{text}</dd>,
      ])}
    </dl>
  )
}

/**
 * An app of the card: its state, what it runs or needs, and what the user can do about it.
 * @param props - The app, and what takes the replies.
 * @returns The row.
 */
export function AppConnectionRow({ target, isAlone, onReply }: AppConnectionRowProps): ReactNode {
  const { name, title, state, fields, facts, link } = target
  const step = stepOf(target)
  const { isSending, send } = useSending(onReply)
  const [values, setValues] = useState<Readonly<Record<string, string>>>(() =>
    Object.fromEntries(fields.map((field) => [field.name, field.preset])),
  )
  const asks = step === 'approve' || step === 'retry'
  const lacks = fields.some((field) => field.required && (values[field.name] ?? '').trim() === '')
  const progress = progressOf(target)
  return (
    <li data-state={state} aria-label={title}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (asks && !lacks && !isSending) void send(approve(target, values))
        }}
      >
        <div className="companions-app-connection-head">
          <h3>{title}</h3>
          {asks && (
            <Button type="submit" size="sm" disabled={lacks || isSending}>
              {step === 'retry' ? 'Try again' : 'Allow'}
            </Button>
          )}
          {step === 'open' && (
            <a href={link} target="_blank" rel="noopener noreferrer">
              Sign in
            </a>
          )}
          {!isAlone && (asks || step === 'open') && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSending}
              onClick={() => {
                void send({ result: { targets: [{ name, status: 'skipped' }] } })
              }}
            >
              Skip
            </Button>
          )}
        </div>
        <p role="status">{progress}</p>
        {step !== 'none' && <Facts facts={facts} />}
        {asks && (
          <Fields
            fields={fields}
            values={values}
            onChange={(field, value) => {
              setValues({ ...values, [field]: value })
            }}
          />
        )}
      </form>
    </li>
  )
}
