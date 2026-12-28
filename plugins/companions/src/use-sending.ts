import { useState } from 'react'

import type { AppConnectionReply } from './app-connection.ts'

/** Takes a reply, and resolves once Hermes has it or the page shows why not. */
export type OnReply = (reply: AppConnectionReply) => Promise<void>

/**
 * Tells while a reply is on its way, so that it is not sent twice.
 * @param onReply - What takes the reply.
 * @returns Whether one is on its way, and what sends one.
 */
export function useSending(onReply: OnReply): {
  readonly isSending: boolean
  readonly send: OnReply
} {
  const [isSending, setIsSending] = useState(false)
  const send: OnReply = async (reply) => {
    setIsSending(true)
    await onReply(reply)
    setIsSending(false)
  }
  return { isSending, send }
}
